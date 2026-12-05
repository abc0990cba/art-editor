# ADR-0014 — Halftone converter as a fifth project kind

- Status: accepted
- Date: 2026-12-05
- Related: [halftone module](../modules/halftone.md); OpenSpec `add-halftone-workspace`

## Context

Pixel texture/screen engines and vtracer both start from rasters but neither emit analytic
halftone marks (sized circles, tapered ribbons, metaball blobs) as a first-class SVG session.
Users need Halftone-Maker-style control with adaptive parameter ranges tied to canvas size.

## Decision

1. **Fifth `ProjectKind: 'halftone'`** — storage shape matches vector/gradient (source, params,
   svg, stats); no IndexedDB version bump; upgrade-on-read.
2. **Dedicated engine folder** `src/engine/halftone/` with its own scene model. Do not route
   output through `buildGeometry(Doc)` or vtracer.
3. **Area laws** — compact marks `∝ √ink`; line ribbons `∝ ink`. Sample tone as cell averages.
4. **Adaptive bounds** — `deriveHalftoneBounds` is the only min/max source; normalize clamps;
   mark budget raises `cellSize.min`.
5. **Nonzero SVG** — one compound path per colour/kind so overlaps union; optional metaball
   merge remains a separate look.
6. **Draft vs export** — same builders; draft budget ~4k marks, export ~80k in a worker.

## Consequences

- Feature UI never imports other features; shell mounts `HalftoneWorkspace` like vector.
- Pixel halftone texture and `mod.halftone` stay for painted cells; this workspace does not
  replace them.
