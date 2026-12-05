/**
 * Adaptive min/max/step for every halftone knob. Derived from canvas size, sample resolution, cell
 * step and the mark budget so sliders never request more geometry than the generator will emit.
 */

import type { HalftoneGrid, HalftonePlacement } from './params.ts'

export interface Bound {
  min: number
  max: number
  step: number
}

export interface HalftoneBounds {
  canvas: { w: Bound; h: Bound }
  sampleResolution: Bound
  cellSize: Bound
  angle: Bound
  jitter: Bound
  minScale: Bound
  maxScale: Bound
  blur: Bound
  gamma: Bound
  contrast: Bound
  black: Bound
  white: Bound
  lineSpacing: Bound
  widthMin: Bound
  widthMax: Bound
  waveAmp: Bound
  waveLen: Bound
  dropout: Bound
  merge: Bound
  iso: Bound
  sides: Bound
  threshold: Bound
  seed: Bound
  warp: Bound
  cornerRound: Bound
  stippleCount: Bound
  quadtreeDepth: Bound
  /** Hard export mark ceiling used to raise cellSize.min */
  markBudget: number
}

export const EXPORT_MARK_BUDGET = 80_000
/** Preview / Canvas draft mark ceiling (same builders, lower budget). */
export const DRAFT_MARK_BUDGET = 4_000

export interface BoundsContext {
  outputWidth: number
  outputHeight: number
  sampleResolution: number
  cellSize: number
  grid: HalftoneGrid
  placement: HalftonePlacement
  markBudget?: number
}

function bound(min: number, max: number, step: number): Bound {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  return { min: lo, max: hi, step: Math.max(step, Number.EPSILON) }
}

/** Round `v` to the nearest multiple of `step` (stable SVG under micro-slider noise). */
export function snap(v: number, step: number): number {
  if (step <= 0) return v
  return Math.round(v / step) * step
}

/**
 * Estimate how many lattice / line samples a configuration would emit before the budget cap. Used
 * only to raise the cell-size floor — not as a hard reject.
 */
export function estimateMarkCount(w: number, h: number, cell: number, grid: HalftoneGrid): number {
  const c = Math.max(1, cell)
  // Budget against the diagonal span: rotated lattices expand to cover every corner.
  const span = Math.hypot(w, h) + 2 * c
  if (grid === 'line') {
    const lines = Math.ceil(span / c) + 2
    const along = Math.ceil(span / Math.max(c * 0.5, 1)) + 2
    return lines * along
  }
  if (grid === 'ring') {
    const rings = Math.ceil(span / (2 * c)) + 1
    let n = 0
    for (let r = 1; r <= rings; r++) n += Math.max(24, Math.floor((2 * Math.PI * r * c) / c))
    return n
  }
  if (grid === 'column') {
    const rowH = c * 0.55
    const cols = Math.ceil(span / c) + 2
    const rows = Math.ceil(span / rowH) + 2
    return cols * rows
  }
  if (grid === 'hex' || grid === 'triangle') {
    const rowH = c * 0.8660254037844386
    const cols = Math.ceil(span / c) + 2
    const rows = Math.ceil(span / rowH) + 2
    return cols * rows
  }
  if (grid === 'radial') {
    const rings = Math.ceil(span / (2 * c)) + 1
    let n = 1
    for (let r = 1; r <= rings; r++) n += Math.max(6, Math.floor((2 * Math.PI * r * c) / c))
    return n
  }
  if (grid === 'phyllotaxis') {
    return Math.ceil((span / (2 * c)) ** 2) + 8
  }
  const cols = Math.ceil(span / c) + 2
  const rows = Math.ceil(span / c) + 2
  return cols * rows
}

/** Minimum cell size that keeps `estimateMarkCount` at or under `budget`. */
export function cellSizeFloor(w: number, h: number, grid: HalftoneGrid, budget: number): number {
  let lo = 1
  let hi = Math.max(w, h)
  // Binary search the smallest cell whose estimate ≤ budget.
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (estimateMarkCount(w, h, mid, grid) > budget) lo = mid
    else hi = mid
  }
  return Math.max(1, Math.ceil(hi * 1000) / 1000)
}

export function deriveHalftoneBounds(ctx: BoundsContext): HalftoneBounds {
  const w = Math.max(1, ctx.outputWidth)
  const h = Math.max(1, ctx.outputHeight)
  const shortSide = Math.min(w, h)
  const longSide = Math.max(w, h)
  const sample = Math.max(64, Math.min(2048, ctx.sampleResolution || 900))
  const budget = ctx.markBudget ?? EXPORT_MARK_BUDGET
  const floor = cellSizeFloor(w, h, ctx.grid, budget)
  const cellMax = Math.max(floor, shortSide / 4)
  const spacing = Math.max(1, ctx.cellSize || floor)

  const depthMax = Math.max(1, Math.floor(Math.log2(Math.max(2, shortSide / floor))))

  return {
    canvas: {
      w: bound(64, 8192, 1),
      h: bound(64, 8192, 1),
    },
    sampleResolution: bound(64, 2048, 1),
    cellSize: bound(floor, cellMax, 0.5),
    angle: bound(0, 180, 0.5),
    jitter: bound(0, 0.5, 0.01),
    minScale: bound(0, 1, 0.01),
    maxScale: bound(0, 1.4, 0.01),
    blur: bound(0, Math.min(64, sample / 8), 0.5),
    gamma: bound(0.2, 3, 0.01),
    contrast: bound(-1, 1, 0.01),
    black: bound(0, 1, 0.01),
    white: bound(0, 1, 0.01),
    lineSpacing: bound(floor, cellMax, 0.5),
    widthMin: bound(0, 1, 0.01),
    widthMax: bound(0, 1, 0.01),
    waveAmp: bound(0, 2, 0.01),
    waveLen: bound(Math.max(2 * spacing, 2), longSide, 1),
    dropout: bound(0, 1, 0.01),
    merge: bound(0, 2, 0.01),
    iso: bound(0.2, 0.8, 0.01),
    sides: bound(3, 12, 1),
    threshold: bound(0, 1, 0.01),
    seed: bound(0, 1_000_000, 1),
    warp: bound(0, 1, 0.01),
    cornerRound: bound(0, 1, 0.01),
    stippleCount: bound(100, budget, 1),
    quadtreeDepth: bound(1, depthMax, 1),
    markBudget: budget,
  }
}
