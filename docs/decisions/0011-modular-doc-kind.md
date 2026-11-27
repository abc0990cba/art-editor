# ADR-0011 — Modular documents as a separate doc kind

- Status: superseded — the modular canvas mode was removed (2026-11); `docKind` is now
  `'lattice' | 'arrangement'`. Legacy `docKind: 'modular'` files migrate to a square lattice
  in `engine/core/project-parse.ts`. Kept for history only.
- Date: 2026-11-27
- Related: OpenSpec change `add-modular-grids` (historical); ADR-0012 (arrangement mode)

## Context

Logo-style construction needs irregular wide/gutter **tracks** and paint targets at **every
track×track slot** (wide, gutter, crossing — CreateX-style), with rounded-rect modules
hard-unioned into a silhouette. The existing lattice `Grid` + `isPlainSquare` pipeline
assumes uniform (or closed-form) cells and gates square fast paths (RLE, sub-cells, brush
tips, texture). Folding irregular tracks into `GridType` would fight those paths and confuse
hit-testing.

## Decision

Introduce `Doc.docKind: 'lattice' | 'modular'` (default/absent = lattice). Modular MVP uses
family `modularSquare` in `src/engine/modular/`: track patterns + safe DSL → slots → palette
ink → hard path union. Lattice documents are unchanged.

## Alternatives considered

- **New `GridType` with irregular tracks** — rejected: breaks square fast-path contracts and
  O(1) analytic `cellAt` assumptions across paint/render.
- **CreateX-style planar arrangement face paint as primary** — rejected for MVP: wrong paint
  metaphor for the track/module references; kept as backlog for other families.
- **Raw JS formulas for track sizes** — rejected: sandbox risk; safe DSL instead.

## Consequences

- Project IO must round-trip `docKind` / `modular`.
- Canvas pick/stamp/flood/render branch on `isModularDoc`.
- Future families (circle pack, triangle, polar) plug into the same kind without touching
  lattice grids.

## Evidence

- `openspec/changes/add-modular-grids/design.md`
- `src/engine/modular/` + `modular.test.ts`
- Existing lattice constraints documented in `docs/modules/grids.md`
