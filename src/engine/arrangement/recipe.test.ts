import { describe, expect, it } from 'vitest'

import { buildArrangement } from './geometry.ts'
import { buildGrid, gridById } from './grids.ts'
import { STARTER_PACK } from './packs/starter.pack.ts'
import { clearRecipesForTests, upsertRecipe, upsertRecipes } from './recipe-registry.util.ts'
import {
  blankGridRecipe,
  buildRecipePrimitives,
  cloneRecipeTemplate,
  defaultRecipeOp,
  parseGridRecipe,
  parseGridRecipePack,
  parseRecipeOp,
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

  it('compiles new author ops and preserves per-op fields on parse', () => {
    const layers = [
      defaultRecipeOp('seg'),
      defaultRecipeOp('circle'),
      defaultRecipeOp('poly'),
      defaultRecipeOp('hexLattice'),
      defaultRecipeOp('arrayRect'),
      defaultRecipeOp('arrayRadial'),
      defaultRecipeOp('parallels'),
      defaultRecipeOp('wave'),
      defaultRecipeOp('spiral'),
      defaultRecipeOp('rose'),
      defaultRecipeOp('star'),
      defaultRecipeOp('arcs'),
      defaultRecipeOp('diamond'),
      defaultRecipeOp('triLattice'),
    ]
    for (const layer of layers) {
      const round = parseRecipeOp(JSON.parse(JSON.stringify(layer)) as unknown)
      expect(round).toEqual(layer)
    }
    const recipe = {
      ...blankGridRecipe('Author ops'),
      layers,
    }
    const prims = buildRecipePrimitives(recipe, recipeDefaults(recipe))
    expect(prims.length).toBeGreaterThan(20)
    expect(buildArrangement(prims).defect).toBe(0)
    const parsed = parseGridRecipe(JSON.parse(JSON.stringify(recipe)) as unknown)
    expect(parsed?.layers).toEqual(layers)
  })

  it('applies per-op opacity skip, rotation scale shift and radial symmetry', () => {
    const base = defaultRecipeOp('seg')
    const hidden = { ...base, opacity: 0 }
    const mirrored = {
      ...defaultRecipeOp('circle'),
      sym: 'quad' as const,
      scale: 0.8,
      shiftX: 10,
      shiftY: -5,
    }
    const radial = {
      ...defaultRecipeOp('seg'),
      x1: 120,
      y1: 40,
      x2: 120,
      y2: 80,
      sym: 'radial' as const,
      folds: 6,
    }
    const recipe = {
      ...blankGridRecipe('Xform'),
      layers: [hidden, mirrored, radial],
    }
    const prims = buildRecipePrimitives(recipe, recipeDefaults(recipe))
    // hidden seg omitted; circle×4 + radial×6 segs
    expect(prims.length).toBeGreaterThanOrEqual(4 + 6)
    expect(buildArrangement(prims).defect).toBe(0)
    const onlyShift = buildRecipePrimitives(
      {
        ...blankGridRecipe('Shift'),
        layers: [{ ...defaultRecipeOp('circle'), shiftX: 15, shiftY: -8, sym: 'none' }],
      },
      {},
    )
    expect(onlyShift).toHaveLength(1)
    expect(onlyShift[0]).toMatchObject({ kind: 'circle', cx: 135, cy: 112 })
  })

  it('author blank → add/edit/delete → save → reload keeps guides', () => {
    clearRecipesForTests()
    const draft = blankGridRecipe('Round trip')
    expect(draft.layers).toEqual([])
    draft.layers = [defaultRecipeOp('squares'), defaultRecipeOp('circle')]
    draft.layers[1] = { op: 'circle', cx: 80, cy: 80, r: 25, label: 'spot' }
    draft.layers = draft.layers.filter((l) => l.op !== 'squares')
    draft.layers.unshift(defaultRecipeOp('hexLattice'))
    upsertRecipe(draft)
    const reloaded = parseGridRecipe(JSON.parse(JSON.stringify(draft)) as unknown)
    expect(reloaded).not.toBeNull()
    expect(reloaded!.layers).toHaveLength(2)
    expect(reloaded!.layers[0]?.op).toBe('hexLattice')
    expect(reloaded!.layers[1]).toEqual({ op: 'circle', cx: 80, cy: 80, r: 25, label: 'spot' })
    const before = buildRecipePrimitives(draft, recipeDefaults(draft))
    const after = buildRecipePrimitives(reloaded!, recipeDefaults(reloaded!))
    expect(after).toEqual(before)
    expect(gridById(draft.id).id).toBe(draft.id)
  })
})
