# Tasks: add-modular-grids

## 1. Spec & docs

- [x] 1.1 OpenSpec `modular-grids` delta + proposal/design (incl. phase-3 backlog)
- [x] 1.2 `docs/modules/modular-grids.md` + ADR-0011 doc-kind / track-slot model
- [x] 1.3 Update `docs/architecture/engine-map.md` and `docs/README.md` indexes

## 2. Engine

- [x] 2.1 `src/engine/modular/`: dsl, tracks, slots, modules, union, resample + tests
- [x] 2.2 `Doc.docKind` / `Doc.modular`, `docExtent` / buffer helpers, project IO
- [x] 2.3 Geometry dispatch + floodfill / paint topology for modular docs

## 3. UI & state

- [x] 3.1 Project dialog: Lattice vs Modular create; modular pattern/radius/inset fields
- [x] 3.2 Settings + canvas pick/stamp/stroke gated on modular `slotAt`
- [x] 3.3 i18n en/ru; hide lattice-only controls in modular mode
- [x] 3.4 Resample + history checkpoint on modular topology edits

## 4. Gates

- [x] 4.1 `format:check`, `lint`, `arch:check`, `knip`, `tsc --noEmit`, `npm test`

## 5. Phase-3 backlog (explicitly out of this change)

- [x] Full track×track paint (wide, gutter, crossings) + rounded/inset module grid guides
- [ ] Soft fusion (SDF smooth-union / metaball) between modules
- [ ] Selection / move slots; brush radius on slot graph; symmetry
- [ ] Face-paint families: `modularCirclePack`, triangle, polar
- [ ] Guide-drawing arrangement (CreateX / Gridmark planar map) beyond modularSquare
- [ ] Fit-to-fixed-artboard sizing; free non-cumulative slot xy
- [ ] Full `CellShapeId` registry inside modules
