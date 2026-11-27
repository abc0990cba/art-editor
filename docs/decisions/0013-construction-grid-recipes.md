# ADR-0013: Declarative construction-grid recipes

## Status

Accepted (2026-11)

## Context

Gridmark defines grids only in TypeScript (`build(): Primitive[]`). Ditherlab already vendors that
engine and exposes per-grid numeric params plus per-doc param bookmarks (`userGrids`). Users want
to **author new topologies from the UI**, share them beyond one browser, and keep the same kind of
diversity as Circles-in-squares (wide/gutter tracks, cell fills, radial stacks) without shipping a
new JS module for every variant.

## Decision

1. **Recipe DSL (JSON)** — a construction grid is `{ params, layers[] }` where layers are ops
   (`orthoTracks`, `cellFills`, `spokes`, `rings`, `parallels`, `squares`). Ops read shared knobs
   (alt/wide/gutter/inner/…) so one recipe stays as parametric as the hand-written grids.
2. **Compile to `GridDef`** — `gridDefFromRecipe` registers into the same `buildGrid` / `gridById`
   path as builtins; paint, rebase, thumbs, and symmetry stay unchanged.
3. **Three library tiers**
   - Builtin: `GRIDS` in TypeScript (stable ids, never rename).
   - Bundled packs: `engine/arrangement/packs/*.pack.ts` shipped to every client.
   - User library: IndexedDB `constructionGrids` (device-local, import/export JSON packs).
4. **Doc snapshot** — `arrangement.recipes[]` embeds every custom recipe the document uses, so a
   shared project rebuilds faces without the author's IndexedDB.

Freehand guide drawing and a full visual node editor are deferred; new ops extend the DSL.

## Consequences

- Custom grid ids use the `recipe:` prefix to avoid colliding with builtins.
- Changing a published recipe's guides renumbers faces (same rule as Gridmark); prefer a new id.
- Community sharing path today: export/import JSON or add recipes to a bundled pack in the repo.
