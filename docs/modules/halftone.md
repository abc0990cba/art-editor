# Halftone workspace

Raster → vector converter project kind (`kind: 'halftone'`). Independent of the pixel `Doc`:
source RGBA + `HalftoneParams` → `HalftoneScene` → SVG with `fill-rule="nonzero"`.

## Pipeline

1. Fit / blur → Rec.709 luminance → autotone / normalize → gamma → contrast → levels → ink `a`.
2. Placement: lattice (square / hex / triangle / radial), line ribbons, stipple, or quadtree.
3. Compact marks size with √`a`; ribbons width ∝ `a`; optional metaball merge on circles.
4. Multi-ink: mono, duotone (offset angle), CMYK plate groups.

## Adaptive bounds

[`src/engine/halftone/bounds.ts`](../../src/engine/halftone/bounds.ts) derives every slider
min/max/step from canvas size, sample resolution, cell step and the export mark budget
(`EXPORT_MARK_BUDGET`). `normalizeHalftoneParams` clamps through those bounds on every patch.

## UI

[`src/features/halftone/`](../../src/features/halftone/) — preset column, params panel (live
bounds), compare preview, worker render. Pattern mirrors the vector/gradient workspaces.

## Related

- OpenSpec change `add-halftone-workspace`
- ADR-0014 (halftone converter pipeline)
- Roadmap phases V3–V5 in [`docs/roadmap-vector-effects.md`](../roadmap-vector-effects.md)
  (stipple / plates / flow) are partially realized here as a separate scene, not pixel texture.
