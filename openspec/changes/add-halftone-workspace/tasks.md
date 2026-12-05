# Tasks: add-halftone-workspace

## 1. Parameter foundation

- [ ] `params.ts` + `bounds.ts` + tests (clamp, budget floor, invariants)
- [ ] `normalizeHalftoneParams` rounds to step and soft-snaps dependents

## 2. Shell

- [ ] Extend `ProjectKind`, entry, `normalizeProject`, `newHalftoneEntry`
- [ ] `halftone.slice.ts` + store wiring
- [ ] Route surface, creation card, project card badge, top bar, i18n

## 3. Engine pipeline

- [ ] Tone field, grids, marks (√a), lines, merge, stipple, quadtree, plates
- [ ] Scene + SVG (`nonzero`), presets, `renderHalftone` facade
- [ ] Worker + feature hook

## 4. Workspace UI

- [ ] Workspace, preview, params panel (live bounds), preset gallery
- [ ] Export / copy / clear

## 5. Docs and gate

- [ ] Module doc, ADR, PERFLOG row, engine-map / overview update
- [ ] format, lint, arch, knip, tsc, test green
