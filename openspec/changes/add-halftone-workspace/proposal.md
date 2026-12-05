# Proposal: add-halftone-workspace

## Why

Pixel dither and the vtracer workspace both start from a raster, but neither produces
analytic vector halftone marks (sized circles, tapered line ribbons, metaball blobs) that
export as clean SVG. Reference tools (Halftone Maker, xoihazard, effect.app line screens,
tooooools stippling) show the product gap: controllable grids, tone mapping, and true
vector export without hand-painting cells.

## What Changes

- **Fifth project kind** `kind: 'halftone'`: storage union + upgrade-on-read (no IDB version
  bump), zustand slice outside undo history (vector/gradient pattern), dedicated workspace
  with preset gallery, tone/grid/mark panels, Canvas draft preview and SVG blob export.
- **Engine** (`src/engine/halftone/`): adaptive parameter bounds, luminance field (blur,
  gamma, contrast, autotone, normalize, levels), lattice and line placement, √area mark
  sizing, variable-width ribbons, optional metaball merge, stipple/quadtree/radial and
  duotone/CMYK plate groups, scene → nonzero SVG.
- **App chrome**: route surface, creation-dialog card, library badge/thumbnail, i18n en+ru,
  workspace-owned top bar.

## Impact

- Specs: `project-library` (fifth kind), new capability `halftone-workspace`.
- Pixel `Doc`, tool rail, and existing texture/screen engines stay untouched; the new
  pipeline emits its own scene, not `StyledPath[]` from painted cells.
- Engine stays pure; feature → feature imports remain forbidden.

## Out of scope

- Brush/selection tools inside the halftone workspace.
- Routing output through vtracer or `buildGeometry`.
- PDF / DXF / HPGL (roadmap V6).
- WebGL preview with a different formula than the export scene.
- Lloyd Voronoi stippling dependency.
