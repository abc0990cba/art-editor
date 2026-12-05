import { describe, expect, it } from 'vitest'

import { buildLattice, canvasSizeFromBitmap, defaultCellSize } from './grid.ts'
import { normalizeHalftoneParams } from './params.ts'

describe('halftone lattice', () => {
  function expectCornerCoverage(angle: number): void {
    const params = normalizeHalftoneParams({
      outputWidth: 200,
      outputHeight: 120,
      cellSize: 16,
      angle,
      grid: 'square',
      jitter: 0,
      merge: 0,
    })
    const points = buildLattice(params, 20_000)
    expect(points.length).toBeGreaterThan(40)
    const corners: [number, number][] = [
      [0, 0],
      [params.outputWidth, 0],
      [0, params.outputHeight],
      [params.outputWidth, params.outputHeight],
    ]
    for (const [cx, cy] of corners) {
      const nearest = points.reduce(
        (best, p) => Math.min(best, Math.hypot(p.x - cx, p.y - cy)),
        Number.POSITIVE_INFINITY,
      )
      // A cell centre must sit within ~√2 cell of each corner.
      expect(nearest).toBeLessThanOrEqual(params.cellSize * 1.5)
    }
  }

  it('covers every canvas corner when the grid is axis-aligned', () => {
    expectCornerCoverage(0)
  })

  it('covers every canvas corner when the grid is rotated', () => {
    expectCornerCoverage(35)
  })

  it('sizes the canvas from bitmap aspect and picks a dense default cell', () => {
    const size = canvasSizeFromBitmap(1620, 2160, 900)
    expect(size.outputWidth).toBe(675)
    expect(size.outputHeight).toBe(900)
    const cell = defaultCellSize(size.outputWidth, size.outputHeight)
    expect(cell).toBeGreaterThanOrEqual(4)
    expect(cell).toBeLessThanOrEqual(20)
  })
})
