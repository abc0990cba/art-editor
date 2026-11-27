# Design: add-modular-grids

## Context

CreateX paints arrangement **faces**. The product need here is the dual for square tracks:
place **modules on wide×wide slots** of an irregular track grid. Existing `Grid` +
`isPlainSquare` fast paths must stay intact — hence a separate `docKind`.

## Decisions

1. **`docKind` split** — `lattice` (current) vs `modular`. Modular world size = sum of
   resolved tracks; ink length = `colTracks.length * rowTracks.length` (full matrix).
2. **Track + full slot model** — patterns expand to sized tracks with roles `wide` |
   `gutter`; every track×track cell is addressable (CreateX-style: wide, gutter, crossing).
3. **Safe DSL** — whitelist AST (`i,n,W,g`, arithmetic, `sin/cos/lerp/min/max`, ternary);
   never `eval`. Comma-separated literals also accepted.
4. **Module = rounded rect continuum** — `cornerRadius` 0 = square, 1 = circle inscribed in
   the inset box; every slot fills with inset. Grid overlay strokes the same outlines.
5. **Hard union MVP** — per-color compound SVG paths of module rounded rects (opaque fill
   reads as boolean union). Soft fuse reuses metaball later.
6. **Resample on topology change** — map each new slot center through old `slotAt`; push
   history checkpoint before mutate.

## Alternatives rejected

- Extending `GridType` with irregular tracks — fights square RLE/sub/brush tips.
- Planar arrangement face-paint as primary (CreateX) — wrong paint metaphor for refs.
- Raw JS formulas for track sizes — sandbox/XSS and nondeterminism risk.

## Phase 3 backlog (explicit)

- Soft fusion (SDF smooth-union / metaball).
- Selection / move slots; brush radius on slot graph; symmetry.
- Face-paint families: circle+X pack, triangle, polar.
- Guide-drawing arrangement (CreateX/Gridmark).
- Fit-to-fixed-artboard; free non-cumulative slot xy.
- Full `CellShapeId` registry inside modules.
