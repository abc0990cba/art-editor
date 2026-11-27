import { frameHasArea, modulePlacement, pointInModule } from './modules.ts'
import {
  clampModularSpec,
  expandTracks,
  tracksExtent,
  type ModularSquareSpec,
  type Track,
  type TrackRole,
} from './tracks.ts'

export interface SlotBox {
  /** Flat index = row * slotCols + col (full track matrix) */
  index: number
  col: number
  row: number
  x: number
  y: number
  w: number
  h: number
  cx: number
  cy: number
  colRole: TrackRole
  rowRole: TrackRole
}

export interface ModularGrid {
  spec: ModularSquareSpec
  colTracks: Track[]
  rowTracks: Track[]
  slots: SlotBox[]
  slotCols: number
  slotRows: number
  /** Number of track×track faces */
  count: number
  /** Ink buffer length = inner + frame per face */
  paintCount: number
  w: number
  h: number
  insetRef: number
  /** Face under point (track box), or −1 */
  slotAt(x: number, y: number): number
  slotAtTrack(x: number, y: number): number
  /**
   * Paint index under point: inner module or outer frame (faceCount + face). Frame exists only when
   * inset/radius leave a gap around the module.
   */
  hitPaint(x: number, y: number): number
  neighbors(i: number): number[]
  center(i: number): { x: number; y: number }
  box(i: number): SlotBox | null
}

function findTrackIndex(tracks: readonly Track[], pos: number): number {
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i]!
    if (pos >= t.start && pos < t.start + t.size) return i
  }
  return -1
}

/** Face grid dims + dual-region paint buffer length. */
export function modularBufferDims(raw: ModularSquareSpec): {
  cols: number
  rows: number
  count: number
  paintCount: number
} {
  const g = makeModularGrid(raw)
  return { cols: g.slotCols, rows: g.slotRows, count: g.count, paintCount: g.paintCount }
}

/**
 * Build the paint grid: every column-track × row-track intersection is a face; each face has an
 * inner module and an optional outer frame (inset/radius gap).
 */
export function makeModularGrid(raw: ModularSquareSpec): ModularGrid {
  const spec = clampModularSpec(raw)
  const colTracks = expandTracks(spec.colPattern, spec.slotCols)
  const rowTracks = expandTracks(spec.rowPattern, spec.slotRows)
  const slotCols = colTracks.length
  const slotRows = rowTracks.length
  const slots: SlotBox[] = []
  for (let row = 0; row < slotRows; row++) {
    const ry = rowTracks[row]!
    for (let col = 0; col < slotCols; col++) {
      const cx = colTracks[col]!
      const index = row * slotCols + col
      slots.push({
        index,
        col,
        row,
        x: cx.start,
        y: ry.start,
        w: cx.size,
        h: ry.size,
        cx: cx.start + cx.size / 2,
        cy: ry.start + ry.size / 2,
        colRole: cx.role,
        rowRole: ry.role,
      })
    }
  }
  const w = tracksExtent(colTracks)
  const h = tracksExtent(rowTracks)
  const count = slots.length
  const paintCount = count * 2
  let insetRef = Infinity
  for (const t of colTracks) insetRef = Math.min(insetRef, t.size)
  for (const t of rowTracks) insetRef = Math.min(insetRef, t.size)
  if (!Number.isFinite(insetRef)) insetRef = 1

  const slotAtTrack = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return -1
    const col = findTrackIndex(colTracks, x)
    const row = findTrackIndex(rowTracks, y)
    if (col < 0 || row < 0) return -1
    return row * slotCols + col
  }

  const hitPaint = (x: number, y: number): number => {
    const face = slotAtTrack(x, y)
    if (face < 0) return -1
    const slot = slots[face]!
    const place = modulePlacement(slot, spec.module, insetRef)
    if (pointInModule(place, x, y)) return face
    if (frameHasArea(slot, spec.module, insetRef)) return count + face
    return face
  }

  const neighbors = (i: number): number[] => {
    if (i < 0 || i >= count) return []
    const col = i % slotCols
    const row = Math.floor(i / slotCols)
    const out: number[] = []
    if (col > 0) out.push(i - 1)
    if (col < slotCols - 1) out.push(i + 1)
    if (row > 0) out.push(i - slotCols)
    if (row < slotRows - 1) out.push(i + slotCols)
    return out
  }

  return {
    spec,
    colTracks,
    rowTracks,
    slots,
    slotCols,
    slotRows,
    count,
    paintCount,
    w,
    h,
    insetRef,
    slotAt: slotAtTrack,
    slotAtTrack,
    hitPaint,
    neighbors,
    center(i) {
      const s = slots[i]
      return s ? { x: s.cx, y: s.cy } : { x: 0, y: 0 }
    },
    box(i) {
      return slots[i] ?? null
    },
  }
}

/** Lift wide×wide-only ink onto full faces (inners); frames stay empty. */
export function expandWideOnlyCells(spec: ModularSquareSpec, wideCells: Uint16Array): Uint16Array {
  const grid = makeModularGrid(spec)
  const out = new Uint16Array(grid.paintCount)
  let wi = 0
  for (const slot of grid.slots) {
    if (slot.colRole !== 'wide' || slot.rowRole !== 'wide') continue
    out[slot.index] = wideCells[wi] ?? 0
    wi++
  }
  return out
}

export function expandWideOnlyCellObj(spec: ModularSquareSpec, wideObj: Uint32Array): Uint32Array {
  const grid = makeModularGrid(spec)
  const out = new Uint32Array(grid.paintCount)
  let wi = 0
  for (const slot of grid.slots) {
    if (slot.colRole !== 'wide' || slot.rowRole !== 'wide') continue
    out[slot.index] = wideObj[wi] ?? 0
    wi++
  }
  return out
}

/** Promote a face-only ink buffer to inner+frame (frames empty). */
export function expandFacesToPaintBuffer(faceCells: Uint16Array, faceCount: number): Uint16Array {
  const out = new Uint16Array(faceCount * 2)
  out.set(faceCells.subarray(0, Math.min(faceCells.length, faceCount)))
  return out
}
