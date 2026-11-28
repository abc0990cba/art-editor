# ADR-0012: Arrangement face paint (CreateX-style)

## Status

Accepted (2026-11)

## Context

Modular square tracks paint modules and frames on a rectangular track matrix. CreateX / LogoFX
(and the MIT open-source Gridmark clone) instead cut a fixed board with arbitrary guide primitives
(segments and circles) and let the user fill the **faces** of that planar arrangement — including
gaps between circles and squares, curved petals, isometric triangles, etc. Users asked for that
behaviour as a first-class mode, while keeping lattice pixel paint unchanged.

## Decision

- Add `docKind: 'arrangement'` beside `lattice` (modular mode was later removed, see ADR-0011).
- Vendor Gridmark’s planar-arrangement engine (`geometry` / `grids` / `overlay`) under
  `src/engine/arrangement/` (MIT, see `NOTICE`).
- Paint buffer indexes **basis faces** (palette indices). Hover/hit use the visible grid’s cell;
  stamping fills every basis piece under that cell.
- Board extent is fixed at 240×240 doc units. Grid library lives in the canvas settings panel.
- Lattice mode stays as it is.

## Consequences

- Switching grids creates a **new scene layer** bound to that grid type (duplicates allowed). The
  Layers panel is the source of truth; activating a layer restores its grid binding. One layer
  never mixes grid types. Clear canvas resets to a single empty layer.
- Project `boardSize` (default 400) is shared by every grid layer; library guides are authored on
  the reference 240 plate and scaled onto the project canvas.
- Brush tip size does not apply; pencil and eraser fill whole faces.
- Paint styles act on the **boundary of the painted region** (union silhouette of faces), not as
  per-face pixel chips: solid fill with `style.radius` rounding, outline convex/concave fillets,
  metaball/contour kernels at **face centres** (plus corner-junction kernels), and silhouette
  extrude. Edge · corner · corner-bridge connectivity joins vertex-touching faces into one
  silhouette. Outline/pixels follow the pixel-grid “steel shape” model: exact `mergeLoops`, empty-wedge
  diamond pinch/web at vertex junctions (Via corner = shallow concave neck; Corner+bridge = deeper
  web), then **constant-radius circular fillets** on every outer and inner corner — adapting to
  triangles, hexes and acute rhombi without raster-melting guide edges.
- Dense grids can produce thousands of faces; arrangements are cached per basis for the session.
