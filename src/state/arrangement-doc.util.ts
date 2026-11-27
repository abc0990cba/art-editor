/**
 * Arrangement document transforms: each construction-grid switch creates a new scene layer bound to
 * that grid type. Layer panel selection activates the bound grid. Ink lives in scene objects.
 */

import {
  arrangementBufferDims,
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
  type ArrangementSpec,
  type GridParams,
  type GridRecipe,
  type UserArrangementGrid,
} from '../engine/arrangement/index.ts'
import { elementFromDoc } from '../engine/core/doc-style.ts'
import { isArrangementDoc, type Doc } from '../engine/core/doc.ts'
import {
  newLayer,
  newObj,
  syncDoc,
  type SceneLayer,
  type SceneLayerArrangement,
} from '../engine/core/scene.ts'

function withRecipeSnapshot(prev: ArrangementSpec, gridId: string): GridRecipe[] | undefined {
  const recipe = getRecipe(gridId)
  const existing = prev.recipes ?? []
  if (!recipe) return existing.length > 0 ? existing : undefined
  // always refresh the snapshot so edits to a custom recipe stick in the doc
  const without = existing.filter((r) => r.id !== recipe.id)
  return [...without, recipe]
}

function cloneBasis(basis: ArrangementSpec['basis']): ArrangementSpec['basis'] {
  return basis.map((l) => ({ id: l.id, params: { ...l.params } }))
}

function bindingOf(
  gridId: string,
  params: GridParams,
  basis?: ArrangementSpec['basis'],
): SceneLayerArrangement {
  return {
    gridId,
    params: { ...params },
    basis: basis ? cloneBasis(basis) : [makeLayer(gridId, params)],
  }
}

function sparseToMap(sparse: Record<number, string>): Map<number, number> {
  const ink = new Map<number, number>()
  for (const [k, raw] of Object.entries(sparse)) {
    const id = Number(k)
    const v = Number(raw)
    if (Number.isFinite(id) && v > 0) ink.set(id, v)
  }
  return ink
}

function layerInkBuffer(layer: SceneLayer, paintCount: number): Uint16Array {
  const buf = new Uint16Array(Math.max(1, paintCount))
  for (const obj of layer.children) {
    if (obj.kind !== 'obj') continue
    for (const [i, v] of obj.cells) {
      if (i >= 0 && i < buf.length && v > 0) buf[i] = v
    }
  }
  return buf
}

function replaceLayerInk(
  doc: Doc,
  layer: SceneLayer,
  ink: Map<number, number>,
): {
  layer: SceneLayer
  doc: Doc
} {
  const cleared: SceneLayer = { ...layer, children: [] }
  if (ink.size === 0) return { layer: cleared, doc }
  const er = newObj(doc, elementFromDoc(doc))
  er.obj.cells = ink
  return {
    doc: er.doc,
    layer: { ...cleared, children: [er.obj] },
  }
}

/** Activate a scene layer's construction-grid binding as the live buffer. */
export function docWithActiveArrangementLayer(doc: Doc, layerId: number): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement || !doc.layers) return null
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer?.arrangement) return null
  const prev = doc.arrangement
  if (prev.activeSceneLayerId === layerId && prev.gridId === layer.arrangement.gridId) return null
  const arrangement: ArrangementSpec = {
    ...prev,
    gridId: layer.arrangement.gridId,
    params: layer.arrangement.params,
    basis: cloneBasis(layer.arrangement.basis),
    activeSceneLayerId: layerId,
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...doc,
    arrangement,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
  })
}

/**
 * Switch construction grid type = always create a new scene layer bound to that type (duplicates
 * allowed). Never remeshes ink across layers.
 */
export function docWithArrangementGrid(
  doc: Doc,
  gridId: string,
  rawParams?: GridParams,
): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  // same type already active, no param override → no-op
  if (prev.gridId === gridId && rawParams === undefined && prev.activeSceneLayerId != null) {
    return null
  }

  const recipes = withRecipeSnapshot(prev, gridId)
  const params = paramsForGrid(gridId, rawParams ?? defaultsForGrid(gridId))
  const basis = [makeLayer(gridId, params)]
  const bind = bindingOf(gridId, params, basis)
  const name = gridById(gridId).name

  let working: Doc = doc.layers ? doc : { ...doc, layers: [] }
  if (!working.layers || working.layers.length === 0) {
    const seed = newLayer(working, name, bind)
    working = { ...seed.doc, layers: [seed.layer] }
  }

  const created = newLayer(working, name, bind)
  const layers = [...(working.layers ?? []), created.layer]
  const arrangement: ArrangementSpec = {
    ...prev,
    gridId,
    params,
    basis,
    activeSceneLayerId: created.layer.id,
    gridLayers: undefined,
    ...(recipes ? { recipes } : {}),
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...created.doc,
    arrangement,
    layers,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
  })
}

/** Patch visible-grid params; remesh only the active scene layer's ink. */
export function docWithArrangementParams(doc: Doc, patch: GridParams): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement || !doc.layers) return null
  const prev = doc.arrangement
  const size = boardSizeOf(prev)
  const nextParams = paramsForGrid(prev.gridId, { ...prev.params, ...patch })
  if (paramsEqual(prev.params, nextParams)) return null
  const oldLayer = makeLayer(prev.gridId, prev.params)
  const newBind = makeLayer(prev.gridId, nextParams)
  let replaced = false
  const nextBasis = prev.basis.map((layer) => {
    if (layer.id === oldLayer.id && paramsEqual(layer.params, oldLayer.params)) {
      replaced = true
      return newBind
    }
    return layer
  })
  const basis = replaced ? nextBasis : [...nextBasis, newBind]
  const remapped = remeshCells(cellsToArrangementMap(doc.cells), prev.basis, basis, size)
  const ink = sparseToMap(remapped)
  const activeId = prev.activeSceneLayerId
  let nextDoc = doc
  const layers = doc.layers.map((l) => {
    if (l.id !== activeId) return l
    const updated = { ...l, arrangement: bindingOf(prev.gridId, nextParams, basis) }
    const replacedInk = replaceLayerInk(nextDoc, updated, ink)
    nextDoc = replacedInk.doc
    return replacedInk.layer
  })
  const arrangement: ArrangementSpec = { ...prev, params: nextParams, basis }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...nextDoc,
    arrangement,
    layers,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
  })
}

/** Resize the project plate; remesh every scene layer's object ink. */
export function docWithArrangementBoardSize(doc: Doc, nextSize: number): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement || !doc.layers) return null
  const prev = doc.arrangement
  const from = boardSizeOf(prev)
  const to = clampBoardSize(nextSize)
  if (from === to) return null

  let nextDoc = doc
  const layers = doc.layers.map((layer) => {
    const bind = layer.arrangement
    if (!bind) return layer
    const paintCount = arrangementBufferDims({ ...prev, basis: bind.basis }).paintCount
    const sparse = cellsToArrangementMap(layerInkBuffer(layer, paintCount))
    const remapped = remeshCells(sparse, bind.basis, bind.basis, from, to)
    const replacedInk = replaceLayerInk(nextDoc, layer, sparseToMap(remapped))
    nextDoc = replacedInk.doc
    return replacedInk.layer
  })

  const arrangement: ArrangementSpec = { ...prev, boardSize: to }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...nextDoc,
    arrangement,
    layers,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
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

/** Clear canvas: drop every scene layer, keep one empty layer for the current grid. */
export function docClearedArrangement(doc: Doc): Doc | null {
  if (!isArrangementDoc(doc) || !doc.arrangement) return null
  const prev = doc.arrangement
  const bind = bindingOf(prev.gridId, prev.params, prev.basis)
  const created = newLayer(
    { ...doc, layers: null, nextNodeId: Math.max(1, doc.nextNodeId) },
    gridById(prev.gridId).name,
    bind,
  )
  const arrangement: ArrangementSpec = {
    ...prev,
    activeSceneLayerId: created.layer.id,
    gridLayers: undefined,
  }
  const dims = arrangementBufferDims(arrangement)
  return syncDoc({
    ...created.doc,
    arrangement,
    layers: [created.layer],
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
  })
}

/** Ensure scene layers carry arrangement bindings (migrate legacy gridLayers / bare scenes). */
export function ensureArrangementLayerBindings(doc: Doc): Doc {
  if (!isArrangementDoc(doc) || !doc.arrangement) return doc
  const prev = doc.arrangement

  if (!doc.layers || doc.layers.length === 0) {
    const bind = bindingOf(prev.gridId, prev.params, prev.basis)
    const created = newLayer(doc, gridById(prev.gridId).name, bind)
    const arrangement: ArrangementSpec = {
      ...prev,
      activeSceneLayerId: created.layer.id,
      gridLayers: undefined,
    }
    const dims = arrangementBufferDims(arrangement)
    return syncDoc({
      ...created.doc,
      arrangement,
      layers: [created.layer],
      cols: dims.cols,
      rows: dims.rows,
      sub: 1,
    })
  }

  if (doc.layers.every((l) => !l.arrangement) && (prev.gridLayers?.length ?? 0) > 0) {
    let nextDoc = doc
    const layers: SceneLayer[] = []
    for (const g of prev.gridLayers!) {
      const bind = bindingOf(g.gridId, g.params, g.basis)
      const created = newLayer(nextDoc, g.name || gridById(g.gridId).name, bind)
      nextDoc = created.doc
      const ink = sparseToMap(g.cells)
      if (ink.size > 0) {
        const seeded = replaceLayerInk(nextDoc, created.layer, ink)
        nextDoc = seeded.doc
        layers.push(seeded.layer)
      } else {
        layers.push(created.layer)
      }
    }
    const active =
      layers.find((l) => l.arrangement?.gridId === prev.gridId) ?? layers[layers.length - 1]!
    const arrangement: ArrangementSpec = {
      ...prev,
      activeSceneLayerId: active.id,
      gridLayers: undefined,
      gridId: active.arrangement!.gridId,
      params: active.arrangement!.params,
      basis: cloneBasis(active.arrangement!.basis),
    }
    const dims = arrangementBufferDims(arrangement)
    return syncDoc({
      ...nextDoc,
      arrangement,
      layers,
      cols: dims.cols,
      rows: dims.rows,
      sub: 1,
    })
  }

  const layers = doc.layers.map((l, i) =>
    l.arrangement
      ? l
      : {
          ...l,
          arrangement: bindingOf(prev.gridId, prev.params, prev.basis),
          name: l.name || (i === doc.layers!.length - 1 ? gridById(prev.gridId).name : l.name),
        },
  )
  const activeId = prev.activeSceneLayerId ?? layers[layers.length - 1]!.id
  if (
    prev.activeSceneLayerId === activeId &&
    layers.every((l, i) => l === doc.layers![i] || l.arrangement)
  ) {
    const unchanged = layers.every((l, i) => l === doc.layers![i])
    if (unchanged) return doc
  }
  return syncDoc({
    ...doc,
    layers,
    arrangement: { ...prev, activeSceneLayerId: activeId, gridLayers: undefined },
  })
}
