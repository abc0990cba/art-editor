import { describe, expect, it } from 'vitest'

import { buildArrangement } from './geometry.ts'
import { buildGrid, gridById } from './grids.ts'
import { STARTER_PACK } from './packs/starter.pack.ts'
import { clearRecipesForTests } from './recipe-registry.util.ts'
import { upsertRecipes } from './recipe-registry.util.ts'
import {
  buildRecipePrimitives,
  cloneRecipeTemplate,
  parseGridRecipe,
  parseGridRecipePack,
  recipeDefaults,
  recipeTemplates,
} from './recipe.ts'

describe('construction grid recipes', () => {
  it('builds faces from the tracks+fills template with zero Euler defect', () => {
    clearRecipesForTests()
    const tpl = recipeTemplates().find((r) => r.layers.some((l) => l.op === 'cellFills'))
    expect(tpl).toBeTruthy()
    const recipe = cloneRecipeTemplate(tpl!, 'Test fills')
    const prims = buildRecipePrimitives(recipe, recipeDefaults(recipe))
    expect(prims.length).toBeGreaterThan(10)
    const arr = buildArrangement(prims)
    expect(arr.defect).toBe(0)
    expect(arr.faces.length).toBeGreaterThan(10)
  })

  it('registers pack recipes so buildGrid resolves them', () => {
    clearRecipesForTests()
    upsertRecipes(STARTER_PACK.grids)
    const id = STARTER_PACK.grids[0]!.id
    expect(gridById(id).id).toBe(id)
    const prims = buildGrid(id)
    expect(prims.length).toBeGreaterThan(0)
    expect(buildArrangement(prims).defect).toBe(0)
  })

  it('round-trips a pack through JSON', () => {
    const pack = parseGridRecipePack(JSON.parse(JSON.stringify(STARTER_PACK)) as unknown)
    expect(pack?.grids.length).toBe(STARTER_PACK.grids.length)
    expect(parseGridRecipe(pack!.grids[0])).not.toBeNull()
  })
})
