import { makeModularGrid } from './slots.ts'
import type { ModularSquareSpec } from './tracks.ts'

/** Remap dual-region ink onto a new topology by sampling each new face center in the old grid. */
export function resampleModularCells(
  oldSpec: ModularSquareSpec,
  oldCells: Uint16Array,
  newSpec: ModularSquareSpec,
): Uint16Array {
  const oldGrid = makeModularGrid(oldSpec)
  const newGrid = makeModularGrid(newSpec)
  const out = new Uint16Array(newGrid.paintCount)
  const oldN = oldGrid.count
  for (const slot of newGrid.slots) {
    const src = oldGrid.slotAtTrack(slot.cx, slot.cy)
    if (src < 0) continue
    out[slot.index] = oldCells[src] ?? 0
    out[newGrid.count + slot.index] = oldCells[oldN + src] ?? 0
  }
  return out
}

export function resampleModularCellObj(
  oldSpec: ModularSquareSpec,
  oldObj: Uint32Array,
  newSpec: ModularSquareSpec,
): Uint32Array {
  const oldGrid = makeModularGrid(oldSpec)
  const newGrid = makeModularGrid(newSpec)
  const out = new Uint32Array(newGrid.paintCount)
  const oldN = oldGrid.count
  for (const slot of newGrid.slots) {
    const src = oldGrid.slotAtTrack(slot.cx, slot.cy)
    if (src < 0) continue
    out[slot.index] = oldObj[src] ?? 0
    out[newGrid.count + slot.index] = oldObj[oldN + src] ?? 0
  }
  return out
}
