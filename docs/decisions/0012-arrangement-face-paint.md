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

- Switching grids is a **layer switch**: one `ArrangementGridLayer` per grid type (park / restore
  ink, never remesh across types). Returning to a type reopens that same layer.
- Project `boardSize` (default 400) is shared by every grid layer; library guides are authored on
  the reference 240 plate and scaled onto the project canvas.
- Brush tip size / lattice effects do not apply; pencil and eraser fill whole faces.
- Dense grids can produce thousands of faces; arrangements are cached per basis for the session.
