import { evalSizeExpr } from './dsl.ts'

export type TrackRole = 'wide' | 'gutter'

export interface Track {
  size: number
  role: TrackRole
  /** Start offset along the axis */
  start: number
}

export interface TrackPattern {
  /** Wide-track size: number, comma list, or DSL over i,n,W,g */
  wide: string
  /** Gutter-track size */
  gutter: string
}

export interface ModularModuleStyle {
  /** 0 = square, 1 = circle/pill in the inset box */
  cornerRadius: number
  /** Inset as a fraction of the grid's min track size (usually gutter), 0..0.4 */
  inset: number
}

export interface ModularSquareSpec {
  family: 'modularSquare'
  slotCols: number
  slotRows: number
  colPattern: TrackPattern
  rowPattern: TrackPattern
  /** When true, rowPattern mirrors colPattern */
  syncAxes?: boolean
  module: ModularModuleStyle
}

export const DEFAULT_TRACK_PATTERN: TrackPattern = { wide: '48', gutter: '8' }

export const DEFAULT_MODULAR_MODULE: ModularModuleStyle = {
  cornerRadius: 0.35,
  inset: 0.08,
}

export function defaultModularSquareSpec(slotCols = 8, slotRows = 8): ModularSquareSpec {
  return {
    family: 'modularSquare',
    slotCols,
    slotRows,
    colPattern: { ...DEFAULT_TRACK_PATTERN },
    rowPattern: { ...DEFAULT_TRACK_PATTERN },
    syncAxes: true,
    module: { ...DEFAULT_MODULAR_MODULE },
  }
}

const MIN_TRACK = 0.5

/**
 * Expand wide/gutter expressions into an alternating track list ending on a wide: W, g, W, g, …, W
 * with `slotCount` wides.
 */
export function expandTracks(pattern: TrackPattern, slotCount: number): Track[] {
  const n = Math.max(1, Math.floor(slotCount))
  const tracks: Track[] = []
  let cursor = 0
  for (let i = 0; i < n; i++) {
    const wideVars = { i, n, W: 48, g: 8 }
    const wideRaw = evalSizeExpr(pattern.wide, wideVars)
    const wide = Math.max(MIN_TRACK, wideRaw ?? 48)
    tracks.push({ size: wide, role: 'wide', start: cursor })
    cursor += wide
    if (i < n - 1) {
      const gutVars = { i, n: n - 1, W: wide, g: 8 }
      const gutRaw = evalSizeExpr(pattern.gutter, gutVars)
      const gut = Math.max(0, gutRaw ?? 8)
      if (gut > 0) {
        tracks.push({ size: gut, role: 'gutter', start: cursor })
        cursor += gut
      }
    }
  }
  return tracks
}

export function tracksExtent(tracks: readonly Track[]): number {
  if (tracks.length === 0) return 0
  const last = tracks[tracks.length - 1]!
  return last.start + last.size
}

export function clampModularModule(m: ModularModuleStyle): ModularModuleStyle {
  return {
    cornerRadius: Math.min(1, Math.max(0, m.cornerRadius)),
    inset: Math.min(0.4, Math.max(0, m.inset)),
  }
}

export function clampModularSpec(spec: ModularSquareSpec): ModularSquareSpec {
  const slotCols = Math.min(512, Math.max(1, Math.floor(spec.slotCols)))
  const slotRows = Math.min(512, Math.max(1, Math.floor(spec.slotRows)))
  const colPattern = {
    wide: spec.colPattern.wide.trim() || '48',
    gutter: spec.colPattern.gutter.trim() || '8',
  }
  const rowPattern = spec.syncAxes
    ? { ...colPattern }
    : {
        wide: spec.rowPattern.wide.trim() || '48',
        gutter: spec.rowPattern.gutter.trim() || '8',
      }
  return {
    family: 'modularSquare',
    slotCols,
    slotRows,
    colPattern,
    rowPattern,
    syncAxes: !!spec.syncAxes,
    module: clampModularModule(spec.module),
  }
}
