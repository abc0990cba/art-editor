import { describe, expect, it } from 'vitest'

import type { ImportBitmap } from '../import/index.ts'
import { DEFAULT_HALFTONE_PARAMS } from './params.ts'
import { renderHalftone } from './pipeline.ts'
import { HALFTONE_PRESETS } from './presets.ts'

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

describe('halftone line presets', () => {
  it('never emit NaN into the SVG path', () => {
    const bmp = solidBitmap(64, 64, [30, 30, 30])
    for (const id of ['lines', 'lines-diag', 'curves', 'hatch'] as const) {
      const preset = HALFTONE_PRESETS.find((p) => p.id === id)
      const result = renderHalftone(bmp, {
        ...DEFAULT_HALFTONE_PARAMS,
        ...preset?.params,
        outputWidth: 200,
        outputHeight: 200,
        sampleResolution: 64,
      })
      expect(result.svg.includes('NaN')).toBe(false)
      expect(result.stats.marks).toBeGreaterThan(0)
    }
  })
})
