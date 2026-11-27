> **Status: removed.** The modular canvas mode was deleted; legacy files migrate to a square lattice (see ADR-0011). This change is kept as history only.

# Proposal: add-modular-grids

## Why

Lattice grids (`square` / `hex` / …) assume uniform cells and paint face indices. Logo-style
construction needs irregular **track** skeletons (wide/gutter), paint targets at **wide×wide
slots**, and modules (rounded rect → circle) that hard-union into a silhouette — without
breaking square fast paths on existing lattice documents.

## What Changes

- New document discriminant **`docKind: 'lattice' | 'modular'`** (default `lattice` for
  backward compatibility). Modular docs do not use `GridType` lattices.
- MVP family **`modularSquare`**: column/row track patterns (literals or safe DSL), slots at
  wide×wide crossings, ink buffer `slotCols × slotRows` palette indices.
- Module geometry: rounded rect with `cornerRadius` 0…1 and `inset`; render via per-color
  hard path union (compound paths). Soft fusion deferred.
- Paint tools in modular mode: pencil, eraser, flood fill, eyedropper; lattice-only tools
  stay available only on lattice docs.
- Project create/settings UI for modular params; topology edits resample ink by slot centers
  with a history checkpoint.
- New engine domain `src/engine/modular/` (tracks, DSL, slots, modules, union, resample).

## Capabilities

### Added

- `modular-grids`: document kind, track/DSL authoring, slot paint, hard-union render,
  resample-on-edit, MVP tools.

## Non-Goals (phase 3 backlog)

- Soft SDF/metaball fusion between modules.
- Face-paint families (`modularCirclePack`, triangle, polar) and CreateX-style guide
  arrangements.
- Selection/move of slots, brush-radius on the slot graph, symmetry, full `CellShapeId`
  modules, fit-to-fixed-artboard sizing.
