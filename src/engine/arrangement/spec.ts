import { BOARD } from './geometry.ts'
import { GRIDS } from './grids.ts'
import { arrangementFor } from './overlay.ts'

/** Spec stored on Doc when docKind === 'arrangement'. */
export interface ArrangementSpec {
  /** Grid shown on the sheet (also first of basis when starting fresh). */
  gridId: string
  /** Grids whose guides cut the drawing; cells address pieces of this overlay. */
  basis: string[]
}

export const DEFAULT_ARRANGEMENT_GRID = 'circles-in-squares'

export function defaultArrangementSpec(gridId = DEFAULT_ARRANGEMENT_GRID): ArrangementSpec {
  return { gridId, basis: [gridId] }
}

/** Logical board size in document units (matches Gridmark BOARD). */
export function arrangementExtent(): { width: number; height: number } {
  return { width: BOARD, height: BOARD }
}

/** Face count for the current basis — used as the paint buffer length (1×N). */
export function arrangementBufferDims(spec: ArrangementSpec): {
  cols: number
  rows: number
  paintCount: number
} {
  const faces = arrangementFor(spec.basis).faces.length
  return { cols: Math.max(1, faces), rows: 1, paintCount: Math.max(1, faces) }
}

export function parseArrangementSpec(raw: unknown): ArrangementSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const gridId = typeof o['gridId'] === 'string' ? o['gridId'] : DEFAULT_ARRANGEMENT_GRID
  const basisRaw = o['basis']
  const basis = Array.isArray(basisRaw)
    ? basisRaw.filter((id): id is string => typeof id === 'string')
    : [gridId]
  const known = new Set(GRIDS.map((g) => g.id))
  const safeBasis = (basis.length > 0 ? basis : [gridId]).filter((id) => known.has(id))
  const safeGrid = known.has(gridId) ? gridId : (safeBasis[0] ?? DEFAULT_ARRANGEMENT_GRID)
  return {
    gridId: safeGrid,
    basis: safeBasis.length > 0 ? safeBasis : [safeGrid],
  }
}
