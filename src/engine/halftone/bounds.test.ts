import { describe, expect, it } from 'vitest'

import {
  cellSizeFloor,
  deriveHalftoneBounds,
  DRAFT_MARK_BUDGET,
  estimateMarkCount,
  EXPORT_MARK_BUDGET,
  snap,
} from './bounds.ts'
import { normalizeHalftoneParams } from './params.ts'

describe('halftone bounds', () => {
  it('raises cellSize.min so the mark estimate stays under budget', () => {
    const floor = cellSizeFloor(4000, 4000, 'square', EXPORT_MARK_BUDGET)
    expect(estimateMarkCount(4000, 4000, floor, 'square')).toBeLessThanOrEqual(
      EXPORT_MARK_BUDGET * 1.05,
    )
    expect(estimateMarkCount(4000, 4000, floor * 0.5, 'square')).toBeGreaterThan(EXPORT_MARK_BUDGET)
  })

  it('shrinks blur max on small sample fields', () => {
    const big = deriveHalftoneBounds({
      outputWidth: 900,
      outputHeight: 900,
      sampleResolution: 900,
      cellSize: 12,
      grid: 'hex',
      placement: 'lattice',
    })
    const small = deriveHalftoneBounds({
      outputWidth: 200,
      outputHeight: 200,
      sampleResolution: 200,
      cellSize: 12,
      grid: 'hex',
      placement: 'lattice',
    })
    expect(big.blur.max).toBeGreaterThan(small.blur.max)
    expect(small.waveLen.max).toBe(200)
  })

  it('normalize clamps cellSize and keeps black < white', () => {
    const p = normalizeHalftoneParams({
      outputWidth: 4000,
      outputHeight: 4000,
      cellSize: 1,
      black: 0.9,
      white: 0.1,
      widthMin: 0.8,
      widthMax: 0.2,
    })
    const b = deriveHalftoneBounds({
      outputWidth: p.outputWidth,
      outputHeight: p.outputHeight,
      sampleResolution: p.sampleResolution,
      cellSize: p.cellSize,
      grid: p.grid,
      placement: p.placement,
    })
    expect(p.cellSize).toBeGreaterThanOrEqual(b.cellSize.min)
    expect(p.white).toBeGreaterThan(p.black)
    expect(p.widthMax).toBeGreaterThanOrEqual(p.widthMin)
  })

  it('snap rounds to step', () => {
    expect(snap(12.24, 0.5)).toBe(12)
    expect(snap(12.26, 0.5)).toBe(12.5)
  })

  it('draft budget is below export budget', () => {
    expect(DRAFT_MARK_BUDGET).toBeLessThan(EXPORT_MARK_BUDGET)
  })
})
