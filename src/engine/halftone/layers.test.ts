import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { clipPrimitivesByMask } from './clip.ts'
import { createHalftoneLayer, defaultHalftoneLayers, normalizeHalftoneLayers } from './layers.ts'
import { createEmptyMask, fillMaskRect } from './mask.ts'
import { DEFAULT_HALFTONE_PARAMS, normalizeHalftoneParams } from './params.ts'
import { renderHalftone, renderHalftoneLayers } from './pipeline.ts'

function solid(w: number, h: number, v: number): ImportBitmap {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = v
    data[i * 4 + 1] = v
    data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  }
  return { width: w, height: h, data }
}

describe('halftone layers + clip', () => {
  it('clips circles outside the mask', () => {
    const mask = createEmptyMask(100, 100)
    fillMaskRect(mask, { x0: 0, y0: 0, x1: 49, y1: 99 }, 'replace')
    const clipped = clipPrimitivesByMask(
      [
        { kind: 'circle', x: 20, y: 50, r: 5, color: '#000' },
        { kind: 'circle', x: 80, y: 50, r: 5, color: '#000' },
      ],
      mask,
    )
    expect(clipped).toHaveLength(1)
    expect(clipped[0]).toMatchObject({ x: 20 })
  })

  it('composites two layers with complementary masks', () => {
    const bmp = solid(64, 64, 40)
    const base = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 120,
      outputHeight: 120,
      sampleResolution: 64,
      cellSize: 14,
      blur: 0,
      merge: 0,
      grid: 'square',
      mark: 'circle',
      ink: '#111111',
      background: '#ffffff',
    })
    const leftMask = createEmptyMask(120, 120)
    fillMaskRect(leftMask, { x0: 0, y0: 0, x1: 59, y1: 119 }, 'replace')
    const rightMask = createEmptyMask(120, 120)
    fillMaskRect(rightMask, { x0: 60, y0: 0, x1: 119, y1: 119 }, 'replace')

    const layers = [
      createHalftoneLayer(
        { ...base, grid: 'square', mark: 'circle', ink: '#111111' },
        { name: 'Left', mask: leftMask },
      ),
      createHalftoneLayer(
        { ...base, grid: 'line', lineSpacing: 14, cellSize: 14, ink: '#222222' },
        { name: 'Right', mask: rightMask },
      ),
    ]
    const result = renderHalftoneLayers(bmp, layers, { budget: 8_000 })
    expect(result.stats.marks).toBeGreaterThan(5)
    expect(result.svg).toContain('viewBox="0 0 120 120"')
    expect(result.svg.length).toBeGreaterThan(100)
  })

  it('single-layer composite matches plain render mark presence', () => {
    const bmp = solid(48, 48, 30)
    const params = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 100,
      outputHeight: 100,
      sampleResolution: 48,
      cellSize: 12,
      blur: 0,
      merge: 0,
    })
    const single = renderHalftone(bmp, params, { budget: 4_000 })
    const layered = renderHalftoneLayers(bmp, defaultHalftoneLayers(params), { budget: 4_000 })
    expect(layered.stats.marks).toBe(single.stats.marks)
  })

  it('normalizes empty / corrupt layer lists to a base layer', () => {
    const params = normalizeHalftoneParams(DEFAULT_HALFTONE_PARAMS)
    expect(normalizeHalftoneLayers(null, params)).toHaveLength(1)
    expect(normalizeHalftoneLayers([], params)).toHaveLength(1)
    expect(normalizeHalftoneLayers([{}], params)[0]!.mask).toEqual(
      expect.objectContaining({ width: params.outputWidth }),
    )
  })

  it('survives extreme canvas sizes in layer defaults', () => {
    const tiny = normalizeHalftoneParams({ outputWidth: 1, outputHeight: 1, cellSize: 1 })
    const layers = defaultHalftoneLayers(tiny)
    // Params clamp canvas to adaptive min (≥64); mask must match clamped size.
    expect(layers[0]!.mask?.width).toBe(tiny.outputWidth)
    expect(layers[0]!.mask?.data.length).toBe(tiny.outputWidth * tiny.outputHeight)
    const huge = normalizeHalftoneParams({ outputWidth: 4096, outputHeight: 4096, cellSize: 64 })
    expect(defaultHalftoneLayers(huge)[0]!.mask?.width).toBe(huge.outputWidth)
  })
})
