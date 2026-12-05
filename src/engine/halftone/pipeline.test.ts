import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { markScale } from './marks.ts'
import { DEFAULT_HALFTONE_PARAMS, normalizeHalftoneParams } from './params.ts'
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

describe('halftone pipeline', () => {
  it('sizes circles with √area law', () => {
    const params = normalizeHalftoneParams({
      minScale: 0,
      maxScale: 1,
      cellSize: 10,
    })
    expect(markScale(0, params)).toBe(0)
    expect(markScale(1, params)).toBe(1)
    expect(markScale(0.25, params)).toBeCloseTo(0.5, 5)
  })

  it('emits no marks on a white field in size mode', () => {
    const bmp = solidBitmap(64, 64, [255, 255, 255])
    const result = renderHalftone(bmp, {
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 120,
      outputHeight: 120,
      sampleResolution: 64,
      cellSize: 12,
      blur: 0,
      autoTone: false,
      normalize: false,
      contrast: 0,
      gamma: 1,
      minScale: 0,
      maxScale: 1,
      merge: 0,
    })
    expect(result.scene.primitives.length).toBe(0)
  })

  it('is deterministic for the same seed', () => {
    const bmp = solidBitmap(48, 48, [40, 40, 40])
    const params = {
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 100,
      outputHeight: 100,
      sampleResolution: 48,
      cellSize: 10,
      seed: 42,
      blur: 0,
      merge: 0,
    }
    const a = renderHalftone(bmp, params)
    const b = renderHalftone(bmp, params)
    expect(a.svg).toBe(b.svg)
  })

  it('writes nonzero fill and matching viewBox', () => {
    const bmp = solidBitmap(32, 32, [0, 0, 0])
    const result = renderHalftone(bmp, {
      outputWidth: 160,
      outputHeight: 120,
      sampleResolution: 64,
      cellSize: 16,
      blur: 0,
      merge: 0,
    })
    expect(result.svg).toContain('viewBox="0 0 160 120"')
    expect(result.svg).toContain('fill-rule="nonzero"')
  })

  it('builds line ribbons with linear width', () => {
    const bmp = solidBitmap(40, 40, [0, 0, 0])
    const result = renderHalftone(bmp, {
      grid: 'line',
      outputWidth: 100,
      outputHeight: 100,
      sampleResolution: 40,
      lineSpacing: 12,
      widthMin: 0.2,
      widthMax: 1,
      dropout: 0,
      blur: 0,
      merge: 0,
    })
    expect(result.scene.primitives.some((p) => p.kind === 'ribbon')).toBe(true)
  })

  it('keeps many marks on a gradient (no single-dot collapse)', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4)
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const v = Math.round((x / 63) * 255)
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
      outputWidth: 240,
      outputHeight: 240,
      sampleResolution: 64,
      cellSize: 10,
      blur: 1,
      merge: 0,
      normalize: true,
      autoTone: false,
    })
    expect(result.stats.marks).toBeGreaterThan(20)
  })

  it('metaball merge replaces circles with fused contours', () => {
    const data = new Uint8ClampedArray(48 * 48 * 4)
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const v = x < 24 ? 20 : 160
        const i = (y * 48 + x) * 4
        data[i] = v
        data[i + 1] = v
        data[i + 2] = v
        data[i + 3] = 255
      }
    }
    const bmp: ImportBitmap = { width: 48, height: 48, data }
    const result = renderHalftone(bmp, {
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 180,
      outputHeight: 180,
      sampleResolution: 48,
      cellSize: 12,
      minScale: 0,
      maxScale: 1.1,
      merge: 1.1,
      falloff: 'gooey',
      iso: 0.47,
      blur: 0,
      normalize: false,
      autoTone: false,
      contrast: 0,
      gamma: 1,
    })
    const contours = result.scene.primitives.filter((p) => p.kind === 'contour')
    const circles = result.scene.primitives.filter((p) => p.kind === 'circle')
    expect(circles.length).toBe(0)
    expect(contours.length).toBeGreaterThan(0)
    // Finer liquid field yields more lobed islands than a coarse flood plate.
    expect(contours.length).toBeLessThan(800)
  })
})
