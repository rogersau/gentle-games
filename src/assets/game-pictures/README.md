# Gentle Games picture library — Soft Matte Gouache

The 121 transparent PNGs in this directory were generated with Nano Banana in the **Soft Matte Gouache & Storybook Paper** art direction defined in [`DESIGN.md`](../../../DESIGN.md) to match the Pebble & Paper visual system and the game icons in [`src/assets/game-icons/`](../game-icons/).

## Art direction & pipeline

- **Medium:** Scandinavian children's picture-book dry-brush matte gouache with soft tonal shading and organic rounded silhouettes.
- **Palette:** Muted botanical Pebble & Paper pigments (cream-oat, sage moss, sea mist, dusk slate, terracotta clay, honey ochre, dusty rose, warm taupe, and soft cocoa) — no black outlines, no neon, no 3D gloss, no drop shadows, and no pure `#FFFFFF`/`#000000`.
- **Faces:** Inanimate objects have no faces; animals use tiny calm cocoa dot eyes without blush or sparkles.
- **Production:** Generated across 14 thematic sprite sheets (13 × 3×3 + 1 × 2×2) on a uniform `#D8A8E0` soft orchid chroma-key background, then isolated with edge-decontaminated alpha matting and centred onto 160 × 160 transparent RGBA PNG canvases.

Games render these pictures through `GamePicture` across **Memory Snap**, **Pattern Train**, **Category Match**, **Number Picnic**, and supporting controls. Pass a catalogue name such as `turtle` or `guitar`. Previously stored legacy symbols resolve to the same packaged artwork.

[View the full picture sheet](../../../docs/assets/game-pictures.png).
