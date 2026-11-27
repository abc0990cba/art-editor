# ADR-0013: Declarative construction-grid recipes

## Status

Accepted (2026-11); amended for Grid Author / per-op fields.

## Context

Gridmark defines grids only in TypeScript (`build(): Primitive[]`). Ditherlab already vendors that
engine and exposes per-grid numeric params plus per-doc param bookmarks (`userGrids`). Users want
to **author new topologies from the UI**, share them beyond one browser, and keep the same kind of
diversity as Circles-in-squares (wide/gutter tracks, cell fills, radial stacks) without shipping a
new JS module for every variant.

## Decision

1. **Recipe DSL (JSON)** — a construction grid is `{ params, layers[] }` where layers are ops
   (`orthoTracks`, `cellFills`, `squares`, `parallels`, `spokes`, `rings`, plus author ops
   `seg`, `circle`, `poly`, `hexLattice`, `arrayRect`, `arrayRadial`). Shared `params[]` remain
   optional global knobs; most authoring uses **per-op inline fields** so re-selecting an element
   always edits that element. Unknown ops are ignored on parse (forward-compatible). Coords are
   reference BOARD 240 and scale to project `boardSize` at runtime.
2. **Compile to `GridDef`** — `gridDefFromRecipe` registers into the same `buildGrid` / `gridById`
   path as builtins; paint, rebase, thumbs, and symmetry stay unchanged.
3. **Three library tiers**
   - Builtin: `GRIDS` in TypeScript (stable ids, never rename).
   - Bundled packs: `engine/arrangement/packs/*.pack.ts` shipped to every client.
   - User library: IndexedDB `constructionGrids` (device-local, import/export JSON packs).
4. **Doc snapshot** — `arrangement.recipes[]` embeds every custom recipe the document uses, so a
   shared project rebuilds faces without the author's IndexedDB.
5. **Grid Author UI** — blank new / edit custom opens a dialog with an op stack (add / delete /
   reorder / select), an inspector for the selected op’s fields, and a live SVG preview via
   `buildRecipePrimitives` → `arrangementOverlayPath`. Save upserts the recipe registry and
   IndexedDB. Clone-from-template and pack import/export remain available.

Freehand guide drawing and a full visual node editor remain deferred; nested array stamps are
limited to non-array stamp ops.

## Consequences

- Custom grid ids use the `recipe:` prefix to avoid colliding with builtins.
- Changing a published recipe's guides renumbers faces (same rule as Gridmark); prefer a new id.
- Community sharing path today: export/import JSON or add recipes to a bundled pack in the repo.
- Op compile/parse live in `recipe-op-build.ts` / `recipe-op-parse.ts`; types and defaults in
  `recipe-ops.ts`.
