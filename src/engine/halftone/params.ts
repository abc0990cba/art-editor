/**
 * Halftone converter parameters: canvas, tone, placement, marks, lines, merge, colour plates. Every
 * numeric field is clamped by `normalizeHalftoneParams` through `deriveHalftoneBounds`.
 */

import { deriveHalftoneBounds, snap, type Bound } from './bounds.ts'

export type HalftoneFit = 'contain' | 'cover' | 'stretch'
export type HalftoneGrid =
  | 'square'
  | 'hex'
  | 'triangle'
  | 'radial'
  | 'phyllotaxis'
  | 'line'
  | 'ring'
  | 'column'
export type HalftonePlacement = 'lattice' | 'stipple' | 'quadtree'
export type HalftoneMark =
  | 'circle'
  | 'square'
  | 'diamond'
  | 'triangle'
  | 'hexagon'
  | 'polygon'
  | 'ring'
  | 'cross'
  | 'capsule'
  | 'roundrect'
export type HalftoneMarkAlt = HalftoneMark | 'none'
export type HalftoneMarkAltPattern = 'checker' | 'row' | 'column' | 'random'
export type HalftoneToneMode = 'size' | 'density' | 'threshold'
export type HalftoneScreen = 'none' | 'bayer' | 'blue'
export type HalftoneFalloff = 'tight' | 'smooth' | 'gooey'
export type HalftoneColorMode = 'mono' | 'duotone' | 'cmyk'

export interface HalftoneParams {
  outputWidth: number
  outputHeight: number
  fit: HalftoneFit
  sampleResolution: number
  blur: number
  gamma: number
  contrast: number
  autoTone: boolean
  normalize: boolean
  black: number
  white: number
  invert: boolean
  placement: HalftonePlacement
  grid: HalftoneGrid
  cellSize: number
  angle: number
  jitter: number
  seed: number
  mark: HalftoneMark
  /** Second mark shape interleaved with `mark` when not `none`. */
  markAlt: HalftoneMarkAlt
  markAltPattern: HalftoneMarkAltPattern
  sides: number
  toneMode: HalftoneToneMode
  screen: HalftoneScreen
  minScale: number
  maxScale: number
  threshold: number
  lineSpacing: number
  widthMin: number
  widthMax: number
  waveAmp: number
  waveLen: number
  dropout: number
  warp: number
  /** 0..1 — round ribbon end-caps / polygon corners (softens jagged engraving). */
  cornerRound: number
  merge: number
  falloff: HalftoneFalloff
  iso: number
  stippleCount: number
  quadtreeDepth: number
  colorMode: HalftoneColorMode
  ink: string
  background: string
  includeBackground: boolean
  secondInk: string
}

export const DEFAULT_HALFTONE_PARAMS: HalftoneParams = {
  outputWidth: 900,
  outputHeight: 900,
  fit: 'cover',
  sampleResolution: 900,
  blur: 4,
  gamma: 0.95,
  contrast: -0.2,
  autoTone: false,
  normalize: true,
  black: 0,
  white: 1,
  invert: false,
  placement: 'lattice',
  grid: 'hex',
  cellSize: 11,
  angle: 0,
  jitter: 0,
  seed: 1,
  mark: 'circle',
  markAlt: 'none',
  markAltPattern: 'checker',
  sides: 6,
  toneMode: 'size',
  screen: 'none',
  minScale: 0,
  maxScale: 1,
  threshold: 0.5,
  lineSpacing: 12,
  widthMin: 0,
  widthMax: 1,
  waveAmp: 0,
  waveLen: 120,
  dropout: 0.04,
  warp: 0,
  cornerRound: 0.35,
  merge: 0,
  falloff: 'smooth',
  iso: 0.5,
  stippleCount: 4000,
  quadtreeDepth: 5,
  colorMode: 'mono',
  ink: '#111111',
  background: '#ffffff',
  includeBackground: true,
  secondInk: '#c45c26',
}

function clampBound(raw: unknown, b: Bound, fallback: number): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback
  return snap(Math.min(b.max, Math.max(b.min, n)), b.step)
}

function asBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback
}

function asEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback
}

function asHex(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fallback
}

/**
 * Restore effect defaults while keeping canvas size / fit from the open source (or stock defaults
 * when no source is loaded).
 */
export function resetHalftoneParams(opts?: {
  outputWidth?: number
  outputHeight?: number
  sampleResolution?: number
  cellSize?: number
  lineSpacing?: number
  fit?: HalftoneFit
}): HalftoneParams {
  return normalizeHalftoneParams({
    ...DEFAULT_HALFTONE_PARAMS,
    ...opts,
  })
}

/**
 * Apply a preset from a clean slate: factory defaults ← preset knobs ← kept canvas/fit. Never
 * inherits leftover merge/angle/etc. from the previous selection.
 */
export function composeHalftonePreset(
  partial: Partial<HalftoneParams>,
  keep: Pick<HalftoneParams, 'outputWidth' | 'outputHeight' | 'sampleResolution' | 'fit'>,
): HalftoneParams {
  return normalizeHalftoneParams({
    ...DEFAULT_HALFTONE_PARAMS,
    ...partial,
    outputWidth: keep.outputWidth,
    outputHeight: keep.outputHeight,
    sampleResolution: keep.sampleResolution,
    fit: keep.fit,
  })
}

/**
 * Upgrade any partial / stored blob into a valid parameter set for the given canvas (or the
 * dimensions embedded in `raw`). Always clamps through adaptive bounds.
 */
export function normalizeHalftoneParams(raw: unknown): HalftoneParams {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_HALFTONE_PARAMS
  const softW =
    typeof r['outputWidth'] === 'number' && Number.isFinite(r['outputWidth'])
      ? r['outputWidth']
      : d.outputWidth
  const softH =
    typeof r['outputHeight'] === 'number' && Number.isFinite(r['outputHeight'])
      ? r['outputHeight']
      : d.outputHeight
  const softSample =
    typeof r['sampleResolution'] === 'number' && Number.isFinite(r['sampleResolution'])
      ? r['sampleResolution']
      : d.sampleResolution
  const softCell =
    typeof r['cellSize'] === 'number' && Number.isFinite(r['cellSize']) ? r['cellSize'] : d.cellSize
  const placement = asEnum(r['placement'], ['lattice', 'stipple', 'quadtree'] as const, d.placement)
  const grid = asEnum(
    r['grid'],
    ['square', 'hex', 'triangle', 'radial', 'phyllotaxis', 'line', 'ring', 'column'] as const,
    d.grid,
  )
  const bounds = deriveHalftoneBounds({
    outputWidth: softW,
    outputHeight: softH,
    sampleResolution: softSample,
    cellSize: softCell,
    grid,
    placement,
  })

  let black = clampBound(r['black'], bounds.black, d.black)
  let white = clampBound(r['white'], bounds.white, d.white)
  if (white - black < 0.02) {
    white = Math.min(1, black + 0.02)
    if (white - black < 0.02) black = Math.max(0, white - 0.02)
  }

  const minScale = clampBound(r['minScale'], bounds.minScale, d.minScale)
  let maxScale = clampBound(r['maxScale'], bounds.maxScale, d.maxScale)
  if (maxScale < minScale) maxScale = minScale

  const widthMin = clampBound(r['widthMin'], bounds.widthMin, d.widthMin)
  let widthMax = clampBound(r['widthMax'], bounds.widthMax, d.widthMax)
  if (widthMax < widthMin) widthMax = widthMin
  let dropout = clampBound(r['dropout'], bounds.dropout, d.dropout)
  dropout = Math.min(dropout, widthMax)

  const cellSize = clampBound(r['cellSize'], bounds.cellSize, d.cellSize)
  let lineSpacing = clampBound(r['lineSpacing'], bounds.lineSpacing, d.lineSpacing)
  // Keep step semantics aligned when switching lattice ↔ line/ring.
  if (
    (grid === 'line' || grid === 'ring') &&
    typeof r['lineSpacing'] !== 'number' &&
    typeof r['cellSize'] === 'number'
  ) {
    lineSpacing = clampBound(r['cellSize'], bounds.lineSpacing, d.lineSpacing)
  }

  return {
    outputWidth: clampBound(r['outputWidth'], bounds.canvas.w, d.outputWidth),
    outputHeight: clampBound(r['outputHeight'], bounds.canvas.h, d.outputHeight),
    fit: asEnum(r['fit'], ['contain', 'cover', 'stretch'] as const, d.fit),
    sampleResolution: clampBound(
      r['sampleResolution'],
      bounds.sampleResolution,
      d.sampleResolution,
    ),
    blur: clampBound(r['blur'], bounds.blur, d.blur),
    gamma: clampBound(r['gamma'], bounds.gamma, d.gamma),
    contrast: clampBound(r['contrast'], bounds.contrast, d.contrast),
    autoTone: asBool(r['autoTone'], d.autoTone),
    normalize: asBool(r['normalize'], d.normalize),
    black,
    white,
    invert: asBool(r['invert'], d.invert),
    placement,
    grid,
    cellSize,
    angle: clampBound(r['angle'], bounds.angle, d.angle),
    jitter: clampBound(r['jitter'], bounds.jitter, d.jitter),
    seed: clampBound(r['seed'], bounds.seed, d.seed),
    mark: asEnum(
      r['mark'],
      [
        'circle',
        'square',
        'diamond',
        'triangle',
        'hexagon',
        'polygon',
        'ring',
        'cross',
        'capsule',
        'roundrect',
      ] as const,
      d.mark,
    ),
    markAlt: asEnum(
      r['markAlt'],
      [
        'none',
        'circle',
        'square',
        'diamond',
        'triangle',
        'hexagon',
        'polygon',
        'ring',
        'cross',
        'capsule',
        'roundrect',
      ] as const,
      d.markAlt,
    ),
    markAltPattern: asEnum(
      r['markAltPattern'],
      ['checker', 'row', 'column', 'random'] as const,
      d.markAltPattern,
    ),
    sides: clampBound(r['sides'], bounds.sides, d.sides),
    toneMode: asEnum(r['toneMode'], ['size', 'density', 'threshold'] as const, d.toneMode),
    screen: asEnum(r['screen'], ['none', 'bayer', 'blue'] as const, d.screen),
    minScale,
    maxScale,
    threshold: clampBound(r['threshold'], bounds.threshold, d.threshold),
    lineSpacing,
    widthMin,
    widthMax,
    waveAmp: clampBound(r['waveAmp'], bounds.waveAmp, d.waveAmp),
    waveLen: clampBound(r['waveLen'], bounds.waveLen, d.waveLen),
    dropout,
    warp: clampBound(r['warp'], bounds.warp, d.warp),
    cornerRound: clampBound(r['cornerRound'], bounds.cornerRound, d.cornerRound),
    merge: clampBound(r['merge'], bounds.merge, d.merge),
    falloff: asEnum(r['falloff'], ['tight', 'smooth', 'gooey'] as const, d.falloff),
    iso: clampBound(r['iso'], bounds.iso, d.iso),
    stippleCount: clampBound(r['stippleCount'], bounds.stippleCount, d.stippleCount),
    quadtreeDepth: clampBound(r['quadtreeDepth'], bounds.quadtreeDepth, d.quadtreeDepth),
    colorMode: asEnum(r['colorMode'], ['mono', 'duotone', 'cmyk'] as const, d.colorMode),
    ink: asHex(r['ink'], d.ink),
    background: asHex(r['background'], d.background),
    includeBackground: asBool(r['includeBackground'], d.includeBackground),
    secondInk: asHex(r['secondInk'], d.secondInk),
  }
}
