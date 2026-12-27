# Gentle Games colouring pages — Pebble & Paper Storybook Line Art

These 8 transparent 768×768 PNG ink overlays (plus their generated SVG region paths and 128×128 hit-test grids in [`index.ts`](index.ts)) follow the **Pebble & Paper** Scandinavian children's picture-book style defined in [`DESIGN.md`](../../../DESIGN.md), matching the proportions and calm character of [`src/assets/game-pictures/`](../game-pictures/) and [`src/assets/game-icons/`](../game-icons/).

## Art direction & pipeline

- **Style:** Scandinavian children's picture-book ink line art with gentle, organic rounded silhouettes, chunky wooden-toy forms, and generous, child-friendly closed colourable regions (~20–40 regions per page).
- **Faces:** Inanimate objects (train, submarine, sun, moon, rocket, cottage) and the botanical butterfly have no cartoon faces; living animals (dinosaur, cat, snail, fish) use tiny calm solid dot eyes and minimal gentle expressions.
- **Ink & paper:** Processed by [`scripts/process-coloring-pages.py`](../../../scripts/process-coloring-pages.py) into warm soft cocoa transparent ink overlays (`#4F453D`, never pure black or cool blue-grey) displayed over warm matte drawing paper (`#FCFBF8` in light palettes, `#D8D3C8` in Dusk).

## Page inventory

- `butterfly.png` — Botanical butterfly with symmetrical rounded wings above two five-petal wildflowers
- `dinosaur.png` — Gentle long-necked brontosaurus on a meadow hill beneath a round sun and cloud
- `cottage.png` — Cozy storybook cottage with chimney puff, garden bushes, stepping-stone path, and flowers
- `rocket.png` — Chunky wooden-toy rocket angled past a smooth crescent moon, ringed planet, and soft stars
- `submarine.png` — Rounded toy submarine with portholes, periscope, bubbles, striped storybook fish, and kelp
- `train.png` — Chunky wooden-toy steam locomotive and matching carriage with drifting steam clouds
- `cat.png` — Calm sitting storybook tabby cat on a rounded cushion beside a ball of yarn
- `garden-snail.png` — Gentle storybook snail gliding toward a spotted toadstool mushroom and garden leaves
