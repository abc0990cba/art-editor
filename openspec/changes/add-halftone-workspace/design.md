# Design: add-halftone-workspace

## Context

Vector and gradient workspaces already prove the raster-converter pattern: `ProjectKind`,
own slice, worker, SVG persistence. Pixel halftone (`screen-engine`, texture holes) cannot
emit photo-driven analytic marks. This change adds a fifth kind with a dedicated engine
folder.

## Decisions

1. **Separate scene, not Doc** — marks live in `HalftoneScene`; SVG uses `nonzero` so
   overlapping circles do not XOR. Metaball merge is optional via existing field + marching
   squares adapters.
2. **Adaptive bounds** — `deriveHalftoneBounds` is the only source of slider min/max/step;
   normalize clamps after every patch; mark budget raises `cellSize.min`.
3. **Area laws** — compact marks `∝ √a`; ribbons `∝ a`. Sample tone as cell-rectangle average.
4. **Draft vs export** — same scene builders; draft caps mark count (~4k) for Canvas2D; export
   budget ~80k in a worker. No divergent shader formula.
5. **Storage** — same shape as vector/gradient (`source`, `params`, `svg`, `stats`); no IDB
   version bump.

## Risks

- Dense grids on large canvases: mitigated by budget-driven cell floor.
- Metaball cost: merge step uses a coarse field step; disabled when `merge = 0`.
