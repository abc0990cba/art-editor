import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { clipPrimitivesByMask } from './clip.ts'
import {
  createHalftoneLayer,
  defaultHalftoneLayers,
  layerToTransferable,
  normalizeHalftoneLayers,
} from './layers.ts'
import {
  createEmptyMask,
  createFullMask,
  fillMaskEllipse,
  fillMaskPolygon,
  fillMaskRect,
  invertMask,
  maskFromTransferable,
  maskToTransferable,
} from './mask.ts'
import { DEFAULT_HALFTONE_PARAMS, normalizeHalftoneParams } from './params.ts'
import { renderHalftone, renderHalftoneLayers } from './pipeline.ts'
import { HALFTONE_PRESETS } from './presets.ts'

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

describe('halftone layers edge cases', () => {
  it('renders with tiny output and tiny cell without throwing', () => {
    const bmp = solid(8, 8, 20)
    const params = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 1,
      outputHeight: 1,
      sampleResolution: 8,
      cellSize: 1,
      lineSpacing: 1,
      blur: 0,
      merge: 0,
    })
    const result = renderHalftoneLayers(bmp, defaultHalftoneLayers(params), { budget: 200 })
    expect(result.svg).toContain('viewBox')
    expect(result.stats.ms).toBeGreaterThanOrEqual(0)
  })

  it('renders with huge cell relative to canvas (few marks)', () => {
    const bmp = solid(32, 32, 40)
    const params = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 64,
      outputHeight: 64,
      sampleResolution: 32,
      cellSize: 500,
      blur: 0,
      merge: 0,
      grid: 'square',
      mark: 'circle',
    })
    const result = renderHalftone(bmp, params, { budget: 500 })
    // Huge cell still yields a sparse lattice (not the dense fine-grid path).
    expect(result.stats.marks).toBeLessThan(80)
    expect(result.svg.length).toBeGreaterThan(40)
  })

  it('empty mask yields no marks for that layer', () => {
    const bmp = solid(48, 48, 30)
    const params = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 80,
      outputHeight: 80,
      sampleResolution: 48,
      cellSize: 12,
      blur: 0,
      merge: 0,
    })
    const empty = createEmptyMask(80, 80)
    const layers = [createHalftoneLayer(params, { name: 'Empty', mask: empty })]
    const result = renderHalftoneLayers(bmp, layers, { budget: 2_000 })
    expect(result.stats.marks).toBe(0)
  })

  it('full mask + invisible sibling ignores the hidden layer', () => {
    const bmp = solid(40, 40, 35)
    const base = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 80,
      outputHeight: 80,
      sampleResolution: 40,
      cellSize: 10,
      blur: 0,
      merge: 0,
      ink: '#000000',
    })
    const visible = createHalftoneLayer(base, { name: 'V', mask: createFullMask(80, 80) })
    const hidden = createHalftoneLayer(
      { ...base, ink: '#ff0000' },
      { name: 'H', mask: createFullMask(80, 80) },
    )
    hidden.visible = false
    const both = renderHalftoneLayers(bmp, [visible, hidden], { budget: 2_000 })
    const only = renderHalftoneLayers(bmp, [visible], { budget: 2_000 })
    expect(both.stats.marks).toBe(only.stats.marks)
    expect(both.svg).not.toContain('#ff0000')
  })

  it('lasso/polygon masks and soft clip survive extreme thresholds', () => {
    const mask = createEmptyMask(50, 50)
    fillMaskPolygon(
      mask,
      [
        [5, 5],
        [45, 5],
        [25, 45],
      ],
      'replace',
    )
    const clipped = clipPrimitivesByMask(
      [
        { kind: 'circle', x: 25, y: 20, r: 4, color: '#000' },
        { kind: 'circle', x: 2, y: 2, r: 4, color: '#000' },
      ],
      mask,
      { threshold: 0.99, soft: true },
    )
    expect(clipped.length).toBe(1)
    const soft = clipPrimitivesByMask(
      [{ kind: 'circle', x: 25, y: 20, r: 10, color: '#000' }],
      mask,
      { threshold: 0.01, soft: true },
    )
    expect(soft[0]).toMatchObject({ kind: 'circle' })
    if (soft[0]?.kind === 'circle') expect(soft[0].r).toBeLessThanOrEqual(10)
  })

  it('round-trips transferable layers including mask buffers', () => {
    const params = normalizeHalftoneParams({
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 40,
      outputHeight: 30,
    })
    const mask = createEmptyMask(40, 30)
    fillMaskEllipse(mask, { x0: 5, y0: 5, x1: 20, y1: 20 }, 'add')
    fillMaskRect(mask, { x0: 0, y0: 0, x1: 2, y1: 2 }, 'subtract')
    const layer = createHalftoneLayer(params, { name: 'Packed', mask })
    const packed = layerToTransferable(layer)
    const restored = normalizeHalftoneLayers([packed], params)
    expect(restored).toHaveLength(1)
    expect(restored[0]!.mask?.width).toBe(40)
    const again = maskFromTransferable(maskToTransferable(invertMask(mask)), 40, 30)
    expect(again.data.length).toBe(1200)
  })

  it('composites classic + line presets on complementary masks (regression)', () => {
    const bmp = solid(64, 64, 50)
    const shared = {
      ...DEFAULT_HALFTONE_PARAMS,
      outputWidth: 120,
      outputHeight: 120,
      sampleResolution: 64,
      cellSize: 12,
      blur: 0,
      merge: 0,
    }
    const left = createEmptyMask(120, 120)
    fillMaskRect(left, { x0: 0, y0: 0, x1: 59, y1: 119 }, 'replace')
    const right = invertMask(left)
    const dots = HALFTONE_PRESETS.find((p) => p.id === 'dots')
    const lines = HALFTONE_PRESETS.find((p) => p.id === 'lines')
    expect(dots && lines).toBeTruthy()
    const layers = [
      createHalftoneLayer(normalizeHalftoneParams({ ...shared, ...dots!.params }), {
        name: 'Dots',
        mask: left,
      }),
      createHalftoneLayer(normalizeHalftoneParams({ ...shared, ...lines!.params }), {
        name: 'Lines',
        mask: right,
      }),
    ]
    const result = renderHalftoneLayers(bmp, layers, { budget: 6_000 })
    expect(result.stats.marks).toBeGreaterThan(10)
    expect(result.svg).toContain('viewBox="0 0 120 120"')
  })
})
