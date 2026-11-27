import type { Doc } from '../core/doc.ts'
import type { SceneItem, SceneLayer, SceneObj } from '../core/scene.ts'
import {
  expandFacesToPaintBuffer,
  expandWideOnlyCellObj,
  expandWideOnlyCells,
  makeModularGrid,
  modularBufferDims,
} from './slots.ts'
import type { ModularSquareSpec } from './tracks.ts'

/** Map wide×wide-only buffer indices → full track×track face indices. */
export function wideToFullIndexMap(spec: ModularSquareSpec): Int32Array {
  const grid = makeModularGrid(spec)
  const map = new Int32Array(spec.slotCols * spec.slotRows).fill(-1)
  let wi = 0
  for (const slot of grid.slots) {
    if (slot.colRole !== 'wide' || slot.rowRole !== 'wide') continue
    map[wi++] = slot.index
  }
  return map
}

function remapSparse(cells: Map<number, number>, map: Int32Array): Map<number, number> {
  const out = new Map<number, number>()
  for (const [i, v] of cells) {
    if (i < 0 || i >= map.length) continue
    const j = map[i]!
    if (j >= 0) out.set(j, v)
  }
  return out
}

function remapItems(items: SceneItem[], map: Int32Array): SceneItem[] {
  return items.map((item) => {
    if (item.kind === 'group') return { ...item, children: remapItems(item.children, map) }
    const obj = item as SceneObj
    return { ...obj, cells: remapSparse(obj.cells, map) }
  })
}

function remapLayers(layers: SceneLayer[], map: Int32Array): SceneLayer[] {
  return layers.map((layer) => ({ ...layer, children: remapItems(layer.children, map) }))
}

function maxInkIndex(doc: Doc): number {
  let max = -1
  for (let i = 0; i < doc.cells.length; i++) if ((doc.cells[i] ?? 0) > 0) max = i
  if (doc.layers) {
    const walk = (items: readonly SceneItem[]) => {
      for (const item of items) {
        if (item.kind === 'group') walk(item.children)
        else for (const i of item.cells.keys()) if (i > max) max = i
      }
    }
    for (const layer of doc.layers) walk(layer.children)
  }
  return max
}

/**
 * Ensure modular cols/rows match the face grid and cells length is paintCount (inner+frame).
 * Migrates wide-only and face-only buffers.
 */
export function normalizeModularDoc(doc: Doc): Doc {
  if (doc.docKind !== 'modular' || !doc.modular) return doc
  const spec = doc.modular
  const dims = modularBufferDims(spec)
  if (doc.cols === dims.cols && doc.rows === dims.rows && doc.cells.length === dims.paintCount) {
    return doc
  }
  const wideLen = spec.slotCols * spec.slotRows
  const inkMax = maxInkIndex(doc)
  const wideOnly = inkMax < wideLen && (doc.cells.length === wideLen || doc.cols === spec.slotCols)

  let cells: Uint16Array
  let cellObj = doc.cellObj
  let layers = doc.layers

  if (wideOnly && wideLen !== dims.count) {
    const src =
      doc.cells.length === wideLen
        ? doc.cells
        : (() => {
            const w = new Uint16Array(wideLen)
            w.set(doc.cells.subarray(0, Math.min(doc.cells.length, wideLen)))
            return w
          })()
    cells = expandWideOnlyCells(spec, src)
    if (cellObj) {
      const srcObj =
        cellObj.length === wideLen
          ? cellObj
          : (() => {
              const w = new Uint32Array(wideLen)
              w.set(cellObj.subarray(0, Math.min(cellObj.length, wideLen)))
              return w
            })()
      cellObj = expandWideOnlyCellObj(spec, srcObj)
    }
    if (layers) layers = remapLayers(layers, wideToFullIndexMap(spec))
  } else if (doc.cells.length === dims.count) {
    cells = expandFacesToPaintBuffer(doc.cells, dims.count)
    if (cellObj && cellObj.length === dims.count) {
      const next = new Uint32Array(dims.paintCount)
      next.set(cellObj)
      cellObj = next
    }
  } else {
    cells = new Uint16Array(dims.paintCount)
    cells.set(doc.cells.subarray(0, Math.min(doc.cells.length, dims.paintCount)))
    if (cellObj) {
      const next = new Uint32Array(dims.paintCount)
      next.set(cellObj.subarray(0, Math.min(cellObj.length, dims.paintCount)))
      cellObj = next
    }
  }

  return {
    ...doc,
    cols: dims.cols,
    rows: dims.rows,
    sub: 1,
    cells,
    cellObj,
    layers,
  }
}
