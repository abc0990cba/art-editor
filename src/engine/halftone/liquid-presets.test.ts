import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { composeHalftonePreset, HALFTONE_PRESETS, renderHalftone } from './index.ts'

function grad(w: number, h: number): ImportBitmap {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.round((x / Math.max(1, w - 1)) * 180 + 20)
      const i = (y * w + x) * 4
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
  }
  return { width: w, height: h, data }
}

describe('liquid / blob presets', () => {
  it('renders visible marks with a bounded SVG (no blank mega-path)', () => {
    const bmp = grad(160, 160)
    for (const id of ['liquid', 'blob', 'liquid-neon'] as const) {
      const preset = HALFTONE_PRESETS.find((p) => p.id === id)!
      const params = composeHalftonePreset(preset.params, {
        outputWidth: 720,
        outputHeight: 720,
        sampleResolution: 360,
        fit: 'cover',
      })
      const result = renderHalftone(bmp, params, { budget: 12_000 })
      expect(result.stats.marks, id).toBeGreaterThan(20)
      // Preview must stay browser-friendly — the blank-liquid bug was ~9–28MB SVGs.
      expect(result.svg.length, id).toBeLessThan(1_500_000)
      const hasInk =
        result.scene.primitives.some((p) => p.kind === 'circle') ||
        result.scene.primitives.some((p) => p.kind === 'contour')
      expect(hasInk, id).toBe(true)
    }
  })
})
