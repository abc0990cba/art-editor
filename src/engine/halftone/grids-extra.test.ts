import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { DEFAULT_HALFTONE_PARAMS } from './params.ts'
import { renderHalftone } from './pipeline.ts'

function solidBitmap(w: number, h: number, rgb: [number, number, number]): ImportBitmap {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = rgb[0]
    data[i * 4 + 1] = rgb[1]
    data[i * 4 + 2] = rgb[2]
    data[i * 4 + 3] = 255
  }
  return { width: w, height: h, data }
}

describe('halftone quadtree / ring / phyllotaxis', () => {
  it('quadtree emits many sized leaves, not one canvas circle', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4)
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const v = Math.round(((x + y) / 126) * 200)
        const i = (y * 64 + x) * 4
        data[i] = v
        data[i + 1] = v
        data[i + 2] = v
        data[i + 3] = 255
      }
    }
    const bmp: ImportBitmap = { width: 64, height: 64, data }
    const result = renderHalftone(bmp, {
      ...DEFAULT_HALFTONE_PARAMS,
      placement: 'quadtree',
      quadtreeDepth: 4,
      cellSize: 8,
      outputWidth: 200,
      outputHeight: 200,
      sampleResolution: 64,
      mark: 'circle',
      blur: 0,
      merge: 0,
      normalize: true,
      autoTone: false,
    })
    expect(result.stats.marks).toBeGreaterThan(8)
    const circles = result.scene.primitives.filter((p) => p.kind === 'circle')
    expect(circles.length).toBeGreaterThan(8)
    const maxR = Math.max(...circles.map((c) => c.r))
    expect(maxR).toBeLessThan(80)
  })

  it('builds ring ribbons and phyllotaxis lattices', () => {
    const bmp = solidBitmap(40, 40, [30, 30, 30])
    const ring = renderHalftone(bmp, {
      grid: 'ring',
      outputWidth: 120,
      outputHeight: 120,
      sampleResolution: 40,
      cellSize: 10,
      lineSpacing: 10,
      widthMin: 0.1,
      widthMax: 1,
      dropout: 0,
      blur: 0,
      merge: 0,
    })
    expect(ring.scene.primitives.some((p) => p.kind === 'ribbon')).toBe(true)

    const phy = renderHalftone(bmp, {
      grid: 'phyllotaxis',
      outputWidth: 120,
      outputHeight: 120,
      sampleResolution: 40,
      cellSize: 10,
      blur: 0,
      merge: 0,
    })
    expect(phy.stats.marks).toBeGreaterThan(10)
  })
})
