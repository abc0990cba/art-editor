/** Hit-test and buffer helpers for arrangement (CreateX-style) face paint. */

import type { Arrangement } from './geometry.ts'
import { arrangementFor, piecesByCell, type Cells } from './overlay.ts'
import type { ArrangementSpec } from './spec.ts'

/** Piece ids under the pointer for the visible grid (empty when outside). */
export function arrangementHitPieces(
  spec: ArrangementSpec,
  x: number,
  y: number,
): { cellId: number; pieces: number[] } | null {
  const cellId = arrangementFor([spec.gridId]).locate(x, y)
  if (cellId < 0) return null
  const pieces = piecesByCell(spec.gridId, spec.basis)[cellId] ?? [cellId]
  return { cellId, pieces }
}

/** SVG path of the hovered visible-grid cell (for outline hover). */
export function arrangementHoverPath(spec: ArrangementSpec, cellId: number): string | null {
  const face = arrangementFor([spec.gridId]).faces[cellId]
  return face?.d ?? null
}

/** Guides of the grid shown on the sheet. */
export function arrangementGuidePrimitives(spec: ArrangementSpec): Arrangement['guides'] {
  return arrangementFor([spec.gridId]).guides
}

/** Convert sparse palette-index fills ↔ Gridmark colour-map for rebase. */
export function cellsToArrangementMap(cells: Uint16Array): Cells {
  const out: Cells = {}
  for (let i = 0; i < cells.length; i++) {
    const v = cells[i]
    if (v) out[i] = String(v)
  }
  return out
}

export function arrangementMapToCells(map: Cells, length: number): Uint16Array {
  const out = new Uint16Array(length)
  for (const key of Object.keys(map)) {
    const id = Number(key)
    if (!Number.isFinite(id) || id < 0 || id >= length) continue
    const raw = map[id]
    const v = raw === undefined ? 0 : Number(raw)
    if (v > 0) out[id] = v
  }
  return out
}
