/**
 * Recipe ↔ GridDef registry: keeps parseable recipes alongside the compiled defs registered in
 * grids.extraGrids so buildGrid/gridById resolve custom ids.
 */
import { registerExtraGrid, unregisterExtraGrid } from './grids.ts'
import { gridDefFromRecipe, parseGridRecipe, type GridRecipe } from './recipe.ts'

const recipes = new Map<string, GridRecipe>()

export function upsertRecipe(recipe: GridRecipe): void {
  recipes.set(recipe.id, recipe)
  registerExtraGrid(gridDefFromRecipe(recipe))
}

export function removeRecipe(id: string): void {
  recipes.delete(id)
  unregisterExtraGrid(id)
}

export function getRecipe(id: string): GridRecipe | undefined {
  return recipes.get(id)
}

/** Register every valid recipe; skip malformed entries. */
export function upsertRecipes(list: readonly unknown[]): GridRecipe[] {
  const out: GridRecipe[] = []
  for (const item of list) {
    const recipe = parseGridRecipe(item)
    if (!recipe) continue
    upsertRecipe(recipe)
    out.push(recipe)
  }
  return out
}

/** Test-only: drop all registered recipes. */
export function clearRecipesForTests(): void {
  while (recipes.size > 0) {
    const id = recipes.keys().next().value
    if (id === undefined) break
    removeRecipe(id)
  }
}
