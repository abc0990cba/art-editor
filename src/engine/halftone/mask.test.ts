import { describe, expect, it } from 'vitest'

import {
  createEmptyMask,
  createFullMask,
  fillMaskEllipse,
  fillMaskPolygon,
  fillMaskRect,
  invertMask,
  maskFromTransferable,
  maskToTransferable,
  resizeMask,
  sampleMask,
  subtractMask,
} from './mask.ts'

describe('halftone mask', () => {
  it('creates empty and full masks', () => {
    const empty = createEmptyMask(10, 8)
    expect(empty.data.length).toBe(80)
    expect(sampleMask(empty, 5, 4)).toBe(0)
    const full = createFullMask(10, 8)
    expect(sampleMask(full, 5, 4)).toBe(1)
  })

  it('fills rect / ellipse / polygon and supports subtract', () => {
    const m = createEmptyMask(40, 40)
    fillMaskRect(m, { x0: 5, y0: 5, x1: 15, y1: 15 }, 'replace')
    expect(sampleMask(m, 10, 10)).toBe(1)
    expect(sampleMask(m, 0, 0)).toBe(0)

    fillMaskEllipse(m, { x0: 20, y0: 20, x1: 36, y1: 36 }, 'add')
    expect(sampleMask(m, 28, 28)).toBe(1)

    fillMaskPolygon(
      m,
      [
        [0, 30],
        [10, 30],
        [5, 39],
      ],
      'add',
    )
    expect(sampleMask(m, 5, 34)).toBe(1)

    fillMaskRect(m, { x0: 5, y0: 5, x1: 15, y1: 15 }, 'subtract')
    expect(sampleMask(m, 10, 10)).toBe(0)
  })

  it('subtractMask punches coverage without growing dest', () => {
    const dest = createFullMask(8, 8)
    const cut = createEmptyMask(8, 8)
    fillMaskRect(cut, { x0: 2, y0: 2, x1: 5, y1: 5 }, 'replace')
    subtractMask(dest, cut)
    expect(sampleMask(dest, 0, 0)).toBe(1)
    expect(sampleMask(dest, 3, 3)).toBe(0)
  })

  it('inverts, resizes, and round-trips transferable', () => {
    const m = createEmptyMask(20, 10)
    fillMaskRect(m, { x0: 0, y0: 0, x1: 9, y1: 9 }, 'replace')
    const inv = invertMask(m)
    expect(sampleMask(inv, 2, 2)).toBe(0)
    expect(sampleMask(inv, 15, 5)).toBe(1)

    const big = resizeMask(m, 40, 20)
    expect(big.width).toBe(40)
    expect(sampleMask(big, 5, 5)).toBe(1)

    const packed = maskToTransferable(m)
    const restored = maskFromTransferable(packed, 20, 10)
    expect(restored.width).toBe(20)
    expect(sampleMask(restored, 2, 2)).toBe(1)
  })

  it('handles tiny and huge clamp sizes without throwing', () => {
    const tiny = createFullMask(0.2, -3)
    expect(tiny.width).toBe(1)
    expect(tiny.height).toBe(1)
    const bad = maskFromTransferable({ width: 1e9, height: 1e9, data: new ArrayBuffer(0) }, 16, 16)
    expect(bad.width).toBe(16)
    expect(sampleMask(bad, 0, 0)).toBe(1)
  })
})
