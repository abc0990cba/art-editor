/**
 * Boot the construction-grid recipe registry from bundled packs + IndexedDB user library. Lives
 * above `engine` so storage access stays legal under arch:check.
 */
import { STARTER_PACK, upsertRecipes } from '../engine/arrangement/index.ts'
import { listConstructionGrids } from '../storage/construction-grids.ts'

/** Register starter pack recipes and every saved user recipe. Idempotent. */
export async function ensureConstructionGridLibrary(): Promise<void> {
  upsertRecipes(STARTER_PACK.grids)
  try {
    const entries = await listConstructionGrids()
    upsertRecipes(entries.map((e) => e.recipe))
  } catch {
    /* IndexedDB unavailable — bundled pack still registered */
  }
}
