/** Pure document transforms for arrangement: grid switch = layer switch (one layer per grid type). */

import {
  arrangementBufferDims,
  arrangementMapToCells,
  boardSizeOf,
  cellsToArrangementMap,
  clampBoardSize,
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
import { elementFromDoc } from '../engine/core/doc-style.ts'
import { isArrangementDoc, type Doc } from '../engine/core/doc.ts'
import { appendToLayer } from '../engine/core/scene-resize.ts'
import { newObj, syncDoc } from '../engine/core/scene.ts'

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

/**
 * Write the live arrangement buffer and keep the scene tree from leaking previous grid faces. Scene
 * objects store face indices of the _active_ basis — on a type switch those indices would otherwise
 * composite onto the new topology as ghost fills. Inactive types render from `gridLayers` only.
 */
function applyArrangementBuffer(
  doc: Doc,
  arrangement: ArrangementSpec,
  sparse: Record<number, string>,
): Doc {
  const dims = arrangementBufferDims(arrangement)
  const cells = arrangementMapToCells(sparse, dims.paintCount)
  const base: Doc = {
    ...doc,
    arrangement,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
    cells,
    cellObj: null,
    links: [],
  }
  if (!base.layers) return base

  // wipe stroke objects so syncDoc cannot re-composite foreign face ids
  let layers = base.layers.map((l) => ({ ...l, children: [] as typeof l.children }))
  const ink = new Map<number, number>()
  for (const [k, raw] of Object.entries(sparse)) {
    const id = Number(k)
    const v = Number(raw)
    if (!Number.isFinite(id) || id < 0 || id >= dims.paintCount || !(v > 0)) continue
    ink.set(id, v)
  }
  if (ink.size > 0) {
    const target = layers[layers.length - 1]
    if (target) {
      const er = newObj(base, elementFromDoc(base))
      er.obj.cells = ink
      layers = appendToLayer(layers, target.id, er.obj)
      return syncDoc({ ...er.doc, arrangement, cols: dims.cols, rows: dims.rows, sub: 1, layers })
    }
  }
  return syncDoc({ ...base, layers })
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
  return applyArrangementBuffer(doc, arrangement, layer.cells)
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

  const size = boardSizeOf(prev)
  const params = paramsForGrid(gridId, rawParams ?? existing?.params ?? defaultsForGrid(gridId))
  const basis = [makeLayer(gridId, params)]
  // brand-new type: empty ink only — never remesh / sample from another type
  const cells =
    existing && !paramsEqual(existing.params, params)
      ? remeshCells(existing.cells, existing.basis, basis, size)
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
  const size = boardSizeOf(prev)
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
  const remapped = remeshCells(cellsToArrangementMap(doc.cells), prev.basis, basis, size)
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
  return applyArrangementBuffer(doc, arrangement, remapped)
}

/**
 * Resize the project construction plate. Every grid layer remeshes onto the new size; switching
 * grid types never changes boardSize — only this path does.
 */
export function docWithArrangementBoardSize(doc: Doc, nextSize: number): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  const from = boardSizeOf(prev)
  const to = clampBoardSize(nextSize)
  if (from === to) return null

  const live = cellsToArrangementMap(doc.cells)
  const remappedLive = remeshCells(live, prev.basis, prev.basis, from, to)
  const layers = (prev.gridLayers ?? []).map((layer) => {
    if (layer.gridId === prev.gridId) {
      return { ...layer, cells: remappedLive }
    }
    return {
      ...layer,
      cells: remeshCells(layer.cells, layer.basis, layer.basis, from, to),
    }
  })
  const arrangement: ArrangementSpec = {
    ...prev,
    boardSize: to,
    ...(layers.length > 0 ? { gridLayers: layers } : {}),
  }
  return applyArrangementBuffer(doc, arrangement, remappedLive)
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
    return applyArrangementBuffer(doc, arrangement, {})
  }

  return syncDoc({
    ...doc,
    arrangement: {
      ...prev,
      ...(layers.length > 0 ? { gridLayers: layers } : { gridLayers: undefined }),
    },
  })
}
