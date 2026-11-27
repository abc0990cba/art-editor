/** Pure document transforms for arrangement (CreateX) grid / params / user variants. */

import {
  arrangementBufferDims,
  arrangementMapToCells,
  cellsToArrangementMap,
  defaultsForGrid,
  getRecipe,
  makeLayer,
  paramsEqual,
  paramsForGrid,
  rebase,
  remeshCells,
  type ArrangementSpec,
  type GridParams,
  type GridRecipe,
  type UserArrangementGrid,
} from '../engine/arrangement/index.ts'
import { isArrangementDoc, type Doc } from '../engine/core/doc.ts'
import { syncDoc } from '../engine/core/scene.ts'

/** Ensure the recipe for `gridId` is snapshotted on the doc when it is a custom grid. */
function withRecipeSnapshot(prev: ArrangementSpec, gridId: string): GridRecipe[] | undefined {
  const recipe = getRecipe(gridId)
  const existing = prev.recipes ?? []
  if (!recipe) {
    return existing.length > 0 ? existing : undefined
  }
  if (existing.some((r) => r.id === recipe.id)) return existing
  return [...existing, recipe]
}

/** Switch arrangement grid: carry ink across basis via Gridmark rebase. */
export function docWithArrangementGrid(
  doc: Doc,
  gridId: string,
  rawParams?: GridParams,
): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const params = paramsForGrid(gridId, rawParams ?? defaultsForGrid(gridId))
  if (doc.arrangement.gridId === gridId && rawParams === undefined) return null
  const layer = makeLayer(gridId, params)
  const remapped = rebase(cellsToArrangementMap(doc.cells), doc.arrangement.basis, layer)
  const recipes = withRecipeSnapshot(doc.arrangement, gridId)
  const arrangement: ArrangementSpec = {
    ...doc.arrangement,
    gridId,
    params,
    basis: remapped.basis,
    ...(recipes ? { recipes } : { recipes: undefined }),
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...doc,
    arrangement,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
    cells: arrangementMapToCells(remapped.cells, dims.paintCount),
    cellObj: null,
  })
}

/** Patch visible-grid params; remesh the basis entry that matches the old visible layer. */
export function docWithArrangementParams(doc: Doc, patch: GridParams): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  const nextParams = paramsForGrid(prev.gridId, { ...prev.params, ...patch })
  const oldLayer = makeLayer(prev.gridId, prev.params)
  const newLayer = makeLayer(prev.gridId, nextParams)
  let replaced = false
  const nextBasis = prev.basis.map((layer) => {
    if (layer.id === oldLayer.id && paramsEqual(layer.params, oldLayer.params)) {
      replaced = true
      return newLayer
    }
    return layer
  })
  const basis = replaced ? nextBasis : [...nextBasis, newLayer]
  const remapped = remeshCells(cellsToArrangementMap(doc.cells), prev.basis, basis)
  const arrangement: ArrangementSpec = {
    ...prev,
    params: nextParams,
    basis,
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...doc,
    arrangement,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
    cells: arrangementMapToCells(remapped, dims.paintCount),
    cellObj: null,
  })
}

export function docWithSavedUserGrid(doc: Doc, name: string): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const trimmed = name.trim()
  if (!trimmed) return null
  const entry: UserArrangementGrid = {
    id: `user-${Date.now().toString(36)}`,
    name: trimmed.slice(0, 48),
    baseId: doc.arrangement.gridId,
    params: { ...doc.arrangement.params },
  }
  return syncDoc({
    ...doc,
    arrangement: {
      ...doc.arrangement,
      userGrids: [...(doc.arrangement.userGrids ?? []), entry],
    },
  })
}

export function docWithoutUserGrid(doc: Doc, id: string): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement?.userGrids) return null
  const userGrids = doc.arrangement.userGrids.filter((g) => g.id !== id)
  if (userGrids.length === doc.arrangement.userGrids.length) return null
  return syncDoc({
    ...doc,
    arrangement: {
      ...doc.arrangement,
      ...(userGrids.length > 0 ? { userGrids } : { userGrids: undefined }),
    },
  })
}
