import { expandWideOnlyCellObj, expandWideOnlyCells, modularBufferDims } from './slots.ts'
import type { ModularSquareSpec } from './tracks.ts'

type ModDims = ReturnType<typeof modularBufferDims>

/** Decode cellObj RLE; returns null for empty/blank encoding. */
export function decodeCellObjRle(rle: unknown, length: number): Uint32Array | null {
  if (!Array.isArray(rle) || rle.length < 2) return null
  const out = new Uint32Array(length)
  let i = 0
  for (let k = 0; k + 1 < rle.length; k += 2) {
    const id = Number(rle[k])
    const run = Math.floor(Number(rle[k + 1]))
    if (!Number.isFinite(id) || !Number.isFinite(run) || run <= 0) continue
    for (let j = 0; j < run && i < length; j++) out[i++] = Math.max(0, Math.floor(id))
  }
  return out
}

/** Decode cellObj and lift legacy wide×wide buffers onto the full track matrix when needed. */
export function decodeModularCellObj(
  rle: unknown,
  modular: ModularSquareSpec | undefined,
  modDims: ModDims | null,
  length: number,
  rawLen: number,
): Uint32Array | null {
  const raw = decodeCellObjRle(rle, rawLen)
  if (!raw) return decodeCellObjRle(rle, length)
  if (
    modular &&
    modDims &&
    raw.length === modular.slotCols * modular.slotRows &&
    raw.length !== modDims.count
  ) {
    return expandWideOnlyCellObj(modular, raw)
  }
  if (raw.length === length) return raw
  return decodeCellObjRle(rle, length)
}

/** Allocate ink buffer; migrate wide-only modular saves onto the full track matrix. */
export function loadCellsBuffer(
  rawCells: unknown,
  length: number,
  modular: ModularSquareSpec | undefined,
  modDims: ModDims | null,
): Uint16Array {
  const cells = new Uint16Array(length)
  if (!Array.isArray(rawCells)) return cells
  const raw = new Uint16Array(rawCells.length)
  for (let i = 0; i < rawCells.length; i++) {
    const v = Number(rawCells[i])
    raw[i] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0
  }
  if (
    modular &&
    modDims &&
    raw.length === modular.slotCols * modular.slotRows &&
    raw.length !== modDims.count
  ) {
    cells.set(expandWideOnlyCells(modular, raw))
    return cells
  }
  cells.set(raw.subarray(0, length))
  return cells
}
