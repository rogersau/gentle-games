#!/usr/bin/env python3
"""
Process raw black-and-white colouring book illustrations into Gentle Games assets:
  1. Warm soft cocoa transparent ink overlay PNGs (768x768) in src/assets/coloring-pages/
  2. TypeScript region definitions (SVG clip/fill paths + 128x128 RLE hit-test grids)
  3. Optional coloured QA preview sheets to verify zero leaks and crisp region boundaries.

Usage:
  python3 scripts/process-coloring-pages.py <raw_dir> [--qa-dir <qa_dir>]
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from PIL import Image

PAGE_VIEWBOX = 600
OVERLAY_SIZE = 768
TRACE_SIZE = 600  # Full 1:1 resolution with 600x600 viewBox for crisp thin regions (portholes, window panes, leaves)
HIT_GRID_SIZE = 128

# Ordered catalogue of colouring pages
PAGES = [
    ("butterfly", "Butterfly"),
    ("dinosaur", "Dinosaur"),
    ("cottage", "Cottage"),
    ("rocket", "Rocket"),
    ("submarine", "Submarine"),
    ("train", "Train"),
    ("cat", "Cat"),
    ("garden-snail", "Garden Snail"),
]

# Warm soft cocoa ink (#4F453D) aligned with Pebble & Paper warm matte ink & artwork
INK_COLOR_RGB = (79, 69, 61)
PAPER_QA_RGB = (252, 251, 248)  # Warm cotton paper (#FCFBF8)

# Soft Pebble & Paper botanical QA preview palette (just for visual inspection sheets)
QA_COLORS = [
    (185, 199, 172),  # Moss
    (168, 201, 198),  # Sea
    (182, 188, 216),  # Dusk
    (216, 174, 150),  # Clay
    (226, 202, 142),  # Honey
    (215, 174, 175),  # Rose
    (239, 230, 213),  # Oat
    (198, 213, 184),  # Sage
    (191, 212, 210),  # Mist
    (207, 160, 139),  # Terracotta
    (236, 216, 168),  # Butter
    (199, 196, 220),  # Soft slate
]


def make_ink_overlay(img: Image.Image, out_path: Path) -> None:
    """Create a 768x768 lossless indexed PNG with warm soft cocoa ink (#4F453D) and 256-level alpha."""
    gray = img.convert("L").resize((OVERLAY_SIZE, OVERLAY_SIZE), Image.Resampling.LANCZOS)
    lum = np.asarray(gray, dtype=np.float32)

    # Smooth anti-aliased alpha ramp: lum >= 232 -> transparent, lum <= 70 -> opaque
    alpha = np.clip((232.0 - lum) / (232.0 - 70.0), 0.0, 1.0)
    # Slight gamma to keep strokes crisp and solid
    alpha = np.power(alpha, 0.85)
    alpha_u8 = np.round(alpha * 255.0).astype(np.uint8)

    # Every pixel shares INK_COLOR_RGB and differs only in alpha (0..255), so a 256-entry
    # indexed palette + tRNS chunk is 100% lossless RGBA at ~1/3 the PNG byte size.
    indexed = Image.fromarray(alpha_u8, mode="P")
    palette: List[int] = []
    for _ in range(256):
        palette.extend(INK_COLOR_RGB)
    indexed.putpalette(palette)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    indexed.save(out_path, optimize=True, transparency=bytes(range(256)))


def connected_components(white_mask: np.ndarray) -> Tuple[np.ndarray, List[int]]:
    """4-connected component labeling on a boolean 2D array."""
    h, w = white_mask.shape
    areas: List[int] = [0]
    current = 0

    # Scanline / BFS in pure Python is fast enough at 600x600 (~360k px)
    white_list = white_mask.tolist()
    label_list = [[0] * w for _ in range(h)]

    for y in range(h):
        row_w = white_list[y]
        row_l = label_list[y]
        for x in range(w):
            if row_w[x] and row_l[x] == 0:
                current += 1
                q = deque([(y, x)])
                label_list[y][x] = current
                count = 0
                while q:
                    cy, cx = q.popleft()
                    count += 1
                    if cy > 0 and white_list[cy - 1][cx] and label_list[cy - 1][cx] == 0:
                        label_list[cy - 1][cx] = current
                        q.append((cy - 1, cx))
                    if cy + 1 < h and white_list[cy + 1][cx] and label_list[cy + 1][cx] == 0:
                        label_list[cy + 1][cx] = current
                        q.append((cy + 1, cx))
                    if cx > 0 and white_list[cy][cx - 1] and label_list[cy][cx - 1] == 0:
                        label_list[cy][cx - 1] = current
                        q.append((cy, cx - 1))
                    if cx + 1 < w and white_list[cy][cx + 1] and label_list[cy][cx + 1] == 0:
                        label_list[cy][cx + 1] = current
                        q.append((cy, cx + 1))
                areas.append(count)

    return np.array(label_list, dtype=np.int32), areas


def multi_source_bfs_expand(labels: np.ndarray, max_steps: int) -> np.ndarray:
    """
    Simultaneously expand labeled regions (>0) into unlabeled pixels (0) up to max_steps.
    Adjacent regions meet cleanly along the exact centerline of black outlines -> zero halo!
    """
    h, w = labels.shape
    grid = labels.tolist()
    dist = [[-1] * w for _ in range(h)]
    q: deque[Tuple[int, int]] = deque()

    # Seed with boundary pixels of labeled regions
    for y in range(h):
        row = grid[y]
        for x in range(w):
            if row[x] > 0:
                dist[y][x] = 0
                # Only enqueue if adjacent to an unlabeled pixel
                if (
                    (y > 0 and grid[y - 1][x] == 0)
                    or (y + 1 < h and grid[y + 1][x] == 0)
                    or (x > 0 and grid[y][x - 1] == 0)
                    or (x + 1 < w and grid[y][x + 1] == 0)
                ):
                    q.append((y, x))

    while q:
        cy, cx = q.popleft()
        cd = dist[cy][cx]
        if cd >= max_steps:
            continue
        lbl = grid[cy][cx]
        nd = cd + 1
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and grid[ny][nx] == 0:
                grid[ny][nx] = lbl
                dist[ny][nx] = nd
                q.append((ny, nx))

    return np.array(grid, dtype=np.int32)


def trace_mask_loops(mask: np.ndarray) -> List[List[Tuple[int, int]]]:
    """
    Extract exact closed directed boundary loops (outer CW, holes CCW in screen coords)
    from a boolean 2D mask of shape (h, w). Coordinates live on integer dual grid (0..w, 0..h).
    """
    h, w = mask.shape
    # Build adjacency map of directed edges: vertex -> list of next vertices
    # Convention: filled pixel (y, x) has corners (x, y)-(x+1, y)-(x+1, y+1)-(x, y+1) in CW order.
    # So each boundary edge keeps mask=True on its RIGHT side!
    adj: Dict[Tuple[int, int], List[Tuple[int, int]]] = {}

    def add_edge(u: Tuple[int, int], v: Tuple[int, int]) -> None:
        adj.setdefault(u, []).append(v)

    m = mask
    # Top edges of True pixels whose top neighbor is False: (x, y) -> (x+1, y)
    top_edges = m.copy()
    top_edges[1:, :] &= ~m[:-1, :]
    ys, xs = np.nonzero(top_edges)
    for y, x in zip(ys.tolist(), xs.tolist()):
        add_edge((x, y), (x + 1, y))

    # Bottom edges of True pixels whose bottom neighbor is False: (x+1, y+1) -> (x, y+1)
    bot_edges = m.copy()
    bot_edges[:-1, :] &= ~m[1:, :]
    ys, xs = np.nonzero(bot_edges)
    for y, x in zip(ys.tolist(), xs.tolist()):
        add_edge((x + 1, y + 1), (x, y + 1))

    # Left edges of True pixels whose left neighbor is False: (x, y+1) -> (x, y)
    left_edges = m.copy()
    left_edges[:, 1:] &= ~m[:, :-1]
    ys, xs = np.nonzero(left_edges)
    for y, x in zip(ys.tolist(), xs.tolist()):
        add_edge((x, y + 1), (x, y))

    # Right edges of True pixels whose right neighbor is False: (x+1, y) -> (x+1, y+1)
    right_edges = m.copy()
    right_edges[:, :-1] &= ~m[:, 1:]
    ys, xs = np.nonzero(right_edges)
    for y, x in zip(ys.tolist(), xs.tolist()):
        add_edge((x + 1, y), (x + 1, y + 1))

    loops: List[List[Tuple[int, int]]] = []

    while adj:
        start = next(iter(adj))
        nxt = adj[start].pop()
        if not adj[start]:
            del adj[start]
        loop = [start]
        prev = start
        curr = nxt
        while curr != start:
            loop.append(curr)
            candidates = adj.get(curr)
            if not candidates:
                break
            if len(candidates) == 1:
                chosen = candidates.pop()
                del adj[curr]
            else:
                # Saddle point: prefer turning right (keeps loops non-crossing)
                dx = curr[0] - prev[0]
                dy = curr[1] - prev[1]
                # Right turn vector in screen coords (y down): (-dy, dx)
                right_target = (curr[0] - dy, curr[1] + dx)
                if right_target in candidates:
                    candidates.remove(right_target)
                    chosen = right_target
                else:
                    chosen = candidates.pop()
                if not candidates:
                    del adj[curr]
            prev = curr
            curr = chosen
        if len(loop) >= 3:
            loops.append(loop)

    return loops


def simplify_collinear(pts: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
    """Remove redundant collinear vertices on a closed polygon."""
    n = len(pts)
    if n <= 3:
        return pts
    out: List[Tuple[float, float]] = []
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0])
        if abs(cross) > 1e-6:
            out.append(p1)
    return out if len(out) >= 3 else pts


def rdp_open(pts: List[Tuple[float, float]], eps: float) -> List[Tuple[float, float]]:
    """Ramer-Douglas-Peucker simplification for an open polyline."""
    if len(pts) <= 2:
        return pts
    x1, y1 = pts[0]
    x2, y2 = pts[-1]
    dx = x2 - x1
    dy = y2 - y1
    len_sq = dx * dx + dy * dy
    max_dist_sq = -1.0
    max_idx = 0

    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        if len_sq == 0.0:
            d_sq = (px - x1) ** 2 + (py - y1) ** 2
        else:
            t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / len_sq))
            proj_x = x1 + t * dx
            proj_y = y1 + t * dy
            d_sq = (px - proj_x) ** 2 + (py - proj_y) ** 2
        if d_sq > max_dist_sq:
            max_dist_sq = d_sq
            max_idx = i

    if max_dist_sq > eps * eps:
        left = rdp_open(pts[: max_idx + 1], eps)
        right = rdp_open(pts[max_idx:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def rdp_closed(pts: List[Tuple[float, float]], eps: float) -> List[Tuple[float, float]]:
    """Ramer-Douglas-Peucker for a closed polygon by splitting at two farthest points."""
    pts = simplify_collinear(pts)
    if len(pts) <= 4:
        return pts
    # Split at index 0 and farthest vertex from index 0
    x0, y0 = pts[0]
    far_idx = max(
        range(1, len(pts)),
        key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2,
    )
    first_half = rdp_open(pts[: far_idx + 1], eps)
    second_half = rdp_open(pts[far_idx:] + [pts[0]], eps)
    merged = first_half[:-1] + second_half[:-1]
    return merged if len(merged) >= 3 else pts


def polygon_area_signed(pts: List[Tuple[float, float]]) -> float:
    s = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return 0.5 * s


def loops_to_svg_path(loops: List[List[Tuple[int, int]]], scale: float, eps: float) -> str:
    parts: List[str] = []
    for raw_loop in loops:
        scaled = [(x * scale, y * scale) for x, y in raw_loop]
        # Skip microscopic hole artifacts (< 16 sq units in 600x600 space)
        if abs(polygon_area_signed(scaled)) < 16.0:
            continue
        simp = rdp_closed(scaled, eps)
        if len(simp) < 3:
            continue
        cmds = [f"M{round(simp[0][0])} {round(simp[0][1])}"]
        for x, y in simp[1:]:
            cmds.append(f"L{round(x)} {round(y)}")
        cmds.append("Z")
        parts.append("".join(cmds))
    return " ".join(parts)


def rle_encode_grid(grid: np.ndarray) -> str:
    """Encode 2D uint8 region-index grid into compact RLE string 'val:count,...'."""
    flat = grid.ravel().tolist()
    if not flat:
        return ""
    runs: List[str] = []
    curr = flat[0]
    count = 1
    for v in flat[1:]:
        if v == curr:
            count += 1
        else:
            runs.append(f"{curr}:{count}")
            curr = v
            count = 1
    runs.append(f"{curr}:{count}")
    return ",".join(runs)


def process_page(page_id: str, raw_path: Path, out_assets_dir: Path, qa_dir: Path | None) -> dict:
    img = Image.open(raw_path).convert("RGB")

    # 1. Generate transparent charcoal ink PNG overlay (768x768)
    make_ink_overlay(img, out_assets_dir / f"{page_id}.png")

    # 2. Segment colourable regions on 600x600 grayscale image
    gray = img.convert("L").resize((TRACE_SIZE, TRACE_SIZE), Image.Resampling.LANCZOS)
    lum = np.asarray(gray, dtype=np.uint8)

    # Ink mask: anything darker than 165 is part of an outline (no extra dilation needed for bold closed lines)
    is_line = lum < 165
    white_mask = ~is_line

    raw_labels, raw_areas = connected_components(white_mask)

    # Filter out microscopic speckles (< 45 pixels at 600x600 => < 0.0125% of page; preserves window panes, spots, leaves)
    min_area = 45
    # Identify outer border region(s) so background is cleanly ordered as r0 if present
    border_labels = set(
        raw_labels[0, :].tolist()
        + raw_labels[-1, :].tolist()
        + raw_labels[:, 0].tolist()
        + raw_labels[:, -1].tolist()
    )
    border_labels.discard(0)

    valid_raw_ids = [lid for lid in range(1, len(raw_areas)) if raw_areas[lid] >= min_area]
    # Put border/background regions first, then sort remaining by descending area
    valid_raw_ids.sort(key=lambda lid: (0 if lid in border_labels else 1, -raw_areas[lid]))

    # Cap at 200 regions (in practice colouring pages have 15-55)
    valid_raw_ids = valid_raw_ids[:200]

    # Remap to contiguous 1..N
    remap = np.zeros(len(raw_areas), dtype=np.int32)
    for new_idx, old_id in enumerate(valid_raw_ids, start=1):
        remap[old_id] = new_idx
    clean_labels = remap[raw_labels]

    # Expand regions cleanly into black lines (up to 7px at 600x600)
    # Adjacent regions meet right at the outline centerline -> zero white halos!
    expanded_labels = multi_source_bfs_expand(clean_labels, max_steps=7)

    # For hit-test grid, expand even further (up to 16px) so tapping thick lines snaps cleanly
    hit_labels = multi_source_bfs_expand(clean_labels, max_steps=16)

    # Downsample hit grid to 128x128 using nearest neighbor
    grid_img = Image.fromarray(hit_labels.astype(np.uint8), mode="L").resize(
        (HIT_GRID_SIZE, HIT_GRID_SIZE), Image.Resampling.NEAREST
    )
    hit_grid = np.asarray(grid_img, dtype=np.uint8)

    # Trace SVG paths for each region
    scale = PAGE_VIEWBOX / TRACE_SIZE
    regions = []
    for idx in range(1, len(valid_raw_ids) + 1):
        mask = expanded_labels == idx
        loops = trace_mask_loops(mask)
        path_d = loops_to_svg_path(loops, scale=scale, eps=1.8)
        if not path_d:
            continue
        is_bg = valid_raw_ids[idx - 1] in border_labels
        regions.append(
            {
                "id": f"r{idx}",
                "index": idx,
                "path": path_d,
                "isBackground": is_bg,
            }
        )

    # Optional QA preview PNG showing coloured regions + warm cocoa ink overlay
    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        vis = np.full((TRACE_SIZE, TRACE_SIZE, 3), PAPER_QA_RGB, dtype=np.uint8)
        for reg in regions:
            idx = reg["index"]
            color = (244, 240, 232) if reg["isBackground"] else QA_COLORS[(idx - 1) % len(QA_COLORS)]
            vis[expanded_labels == idx] = color
        vis_img = Image.fromarray(vis, mode="RGB").resize(
            (OVERLAY_SIZE, OVERLAY_SIZE), Image.Resampling.NEAREST
        ).convert("RGBA")
        ink_img = Image.open(out_assets_dir / f"{page_id}.png").convert("RGBA")
        comp = Image.alpha_composite(vis_img, ink_img).convert("RGB")
        comp.save(qa_dir / f"{page_id}-qa.png", optimize=True)

    return {
        "id": page_id,
        "viewBoxSize": PAGE_VIEWBOX,
        "gridSize": HIT_GRID_SIZE,
        "hitGridRle": rle_encode_grid(hit_grid),
        "regions": regions,
    }


def ts_single_quote(value: str) -> str:
    escaped = (
        value.replace("\\", "\\\\")
        .replace("'", "\\'")
        .replace("\n", "\\n")
        .replace("\r", "\\r")
    )
    return f"'{escaped}'"


def write_ts_module(pages_data: List[dict], out_ts_path: Path) -> None:
    lines = [
        "// Auto-generated by scripts/process-coloring-pages.py — do not edit by hand.",
        "import type { ImageSourcePropType } from 'react-native';",
        "",
        "export interface ColoringRegion {",
        "  readonly id: string;",
        "  readonly index: number;",
        "  readonly path: string;",
        "  readonly isBackground: boolean;",
        "}",
        "",
        "export interface ColoringPageDefinition {",
        "  readonly id: ColoringPageId;",
        "  readonly viewBoxSize: number;",
        "  readonly gridSize: number;",
        "  readonly hitGridRle: string;",
        "  readonly overlay: ImageSourcePropType;",
        "  readonly regions: readonly ColoringRegion[];",
        "}",
        "",
        "export type ColoringPageId =",
    ]
    for i, p in enumerate(pages_data):
        sep = ";" if i == len(pages_data) - 1 else ""
        lines.append(f"  | '{p['id']}'{sep}")
    lines.extend(
        [
            "",
            "type CompactRegion = readonly [index: number, path: string, isBackground?: 1];",
            "",
            "function regions(items: readonly CompactRegion[]): readonly ColoringRegion[] {",
            "  return items.map(([index, path, isBackground]) => ({",
            "    id: `r${index}`,",
            "    index,",
            "    isBackground: isBackground === 1,",
            "    path,",
            "  }));",
            "}",
            "",
            "export const COLORING_PAGES: readonly ColoringPageDefinition[] = [",
        ]
    )
    for p in pages_data:
        lines.append("  {")
        lines.append(f"    id: '{p['id']}',")
        lines.append(f"    viewBoxSize: {p['viewBoxSize']},")
        lines.append(f"    gridSize: {p['gridSize']},")
        lines.append("    hitGridRle:")
        lines.append(f"      {ts_single_quote(p['hitGridRle'])},")
        lines.append(f"    overlay: require('./{p['id']}.png'),")
        lines.append("    regions: regions([")
        for r in p["regions"]:
            quoted = ts_single_quote(r["path"])
            bg_flag = ", 1" if r["isBackground"] else ""
            single_line = f"      [{r['index']}, {quoted}{bg_flag}],"
            if len(single_line) <= 100:
                lines.append(single_line)
            else:
                lines.append("      [")
                lines.append(f"        {r['index']},")
                lines.append(f"        {quoted},")
                if r["isBackground"]:
                    lines.append("        1,")
                lines.append("      ],")
        lines.append("    ]),")
        lines.append("  },")
    lines.append("] as const;")
    lines.append("")
    lines.append(
        "export const COLORING_PAGE_BY_ID: Readonly<Record<ColoringPageId, ColoringPageDefinition>> ="
    )
    lines.append("  Object.fromEntries(COLORING_PAGES.map((page) => [page.id, page])) as Record<")
    lines.append("    ColoringPageId,")
    lines.append("    ColoringPageDefinition")
    lines.append("  >;")
    lines.append("")

    out_ts_path.parent.mkdir(parents=True, exist_ok=True)
    out_ts_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("raw_dir", type=Path)
    parser.add_argument("--qa-dir", type=Path, default=None)
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    out_assets_dir = repo_root / "src" / "assets" / "coloring-pages"
    pages_data = []

    for page_id, _label in PAGES:
        raw_path = args.raw_dir / f"{page_id}.png"
        if not raw_path.exists():
            raise FileNotFoundError(f"Missing raw colouring page: {raw_path}")
        data = process_page(page_id, raw_path, out_assets_dir, args.qa_dir)
        non_bg = sum(1 for r in data["regions"] if not r["isBackground"])
        total_path_bytes = sum(len(r["path"]) for r in data["regions"])
        print(
            f"{page_id:14s}: {len(data['regions']):2d} regions ({non_bg:2d} foreground), "
            f"paths={total_path_bytes / 1024:.1f}KB, rle={len(data['hitGridRle']) / 1024:.1f}KB"
        )
        pages_data.append(data)

    out_ts = out_assets_dir / "index.ts"
    write_ts_module(pages_data, out_ts)
    print(f"Wrote {out_ts} ({out_ts.stat().st_size / 1024:.1f}KB)")


if __name__ == "__main__":
    main()
