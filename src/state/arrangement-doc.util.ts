/** Pure document transforms for arrangement: grid switch = layer switch (one layer per grid type). */

import {
  arrangementBufferDims,
  arrangementMapToCells,
  cellsToArrangementMap,
  defaultsForGrid,
  getRecipe,
  gridById,
  makeLayer,
  paramsEqual,
  paramsForGrid,
  remeshCells,
  type ArrangementGridLayer,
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

function cloneBasis(basis: ArrangementSpec['basis']): ArrangementSpec['basis'] {
  return basis.map((l) => ({ id: l.id, params: { ...l.params } }))
}

function upsertGridLayer(
  layers: readonly ArrangementGridLayer[],
  layer: ArrangementGridLayer,
): ArrangementGridLayer[] {
  const i = layers.findIndex((l) => l.gridId === layer.gridId)
  if (i < 0) return [...layers, layer]
  const next = [...layers]
  next[i] = layer
  return next
}

/** Park the live buffer into the active grid's layer slot (create or replace). */
function snapshotActiveLayer(doc: Doc, prev: ArrangementSpec): ArrangementGridLayer {
  return {
    gridId: prev.gridId,
    name: gridById(prev.gridId).name,
    params: { ...prev.params },
    basis: cloneBasis(prev.basis),
    cells: cellsToArrangementMap(doc.cells),
  }
}

function activateLayer(
  doc: Doc,
  prev: ArrangementSpec,
  layer: ArrangementGridLayer,
  recipes: GridRecipe[] | undefined,
): Doc {
  const arrangement: ArrangementSpec = {
    ...prev,
    gridId: layer.gridId,
    params: layer.params,
    basis: layer.basis,
    gridLayers: upsertGridLayer(prev.gridLayers ?? [], layer),
    ...(recipes ? { recipes } : {}),
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...doc,
    arrangement,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
    cells: arrangementMapToCells(layer.cells, dims.paintCount),
    cellObj: null,
  })
}

/**
 * Switch construction grid type = switch layer. Parks the current type's ink, restores an existing
 * layer for the target type or creates an empty one — never remeshes across types.
 */
export function docWithArrangementGrid(
  doc: Doc,
  gridId: string,
  rawParams?: GridParams,
): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  if (prev.gridId === gridId && rawParams === undefined) return null

  const recipes = withRecipeSnapshot(prev, gridId)
  let layers = upsertGridLayer(prev.gridLayers ?? [], snapshotActiveLayer(doc, prev))

  const existing = layers.find((l) => l.gridId === gridId)
  if (existing && rawParams === undefined) {
    // return to the parked layer for this type
    return activateLayer(doc, { ...prev, gridLayers: layers }, existing, recipes)
  }

  const params = paramsForGrid(gridId, rawParams ?? existing?.params ?? defaultsForGrid(gridId))
  const basis = [makeLayer(gridId, params)]
  const cells =
    existing && !paramsEqual(existing.params, params)
      ? remeshCells(existing.cells, existing.basis, basis)
      : (existing?.cells ?? {})
  const layer: ArrangementGridLayer = {
    gridId,
    name: gridById(gridId).name,
    params,
    basis,
    cells,
  }
  layers = upsertGridLayer(layers, layer)
  return activateLayer(doc, { ...prev, gridLayers: layers }, layer, recipes)
}

/** Patch visible-grid params; remesh only this type's live layer (other types untouched). */
export function docWithArrangementParams(doc: Doc, patch: GridParams): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  const nextParams = paramsForGrid(prev.gridId, { ...prev.params, ...patch })
  if (paramsEqual(prev.params, nextParams)) return null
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
  const active: ArrangementGridLayer = {
    gridId: prev.gridId,
    name: gridById(prev.gridId).name,
    params: nextParams,
    basis,
    cells: remapped,
  }
  const arrangement: ArrangementSpec = {
    ...prev,
    params: nextParams,
    basis,
    gridLayers: upsertGridLayer(prev.gridLayers ?? [], active),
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

/**
 * Remove a parked grid layer by grid id. Deleting the active type clears its ink but keeps the type
 * selected; deleting another type only drops that layer.
 */
export function docWithoutArrangementGridLayer(doc: Doc, gridId: string): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  const layers = (prev.gridLayers ?? []).filter((l) => l.gridId !== gridId)
  if (layers.length === (prev.gridLayers ?? []).length && prev.gridId !== gridId) return null

  if (prev.gridId === gridId) {
    const empty: ArrangementGridLayer = {
      gridId,
      name: gridById(gridId).name,
      params: prev.params,
      basis: cloneBasis(prev.basis),
      cells: {},
    }
    const arrangement: ArrangementSpec = {
      ...prev,
      ...(layers.length > 0
        ? { gridLayers: upsertGridLayer(layers, empty) }
        : { gridLayers: undefined }),
    }
    const dims = arrangementBufferDims(arrangement)
    return syncDoc({
      ...doc,
      arrangement,
      cols: dims.cols,
      rows: dims.rows,
      cells: new Uint16Array(dims.paintCount),
      cellObj: null,
    })
  }

  return syncDoc({
    ...doc,
    arrangement: {
      ...prev,
      ...(layers.length > 0 ? { gridLayers: layers } : { gridLayers: undefined }),
    },
  })
}
