import { describe, expect, it } from 'vitest'

import { continuousCornerSampleCount, waveSampleCount } from './curve-sample.util.ts'

describe('curve sampling', () => {
  it('gives denser sine samples when wavelength shrinks', () => {
    const coarse = waveSampleCount(240, 60, 20)
    const fine = waveSampleCount(240, 8, 20)
    const tiny = waveSampleCount(240, 2, 20)
    expect(fine).toBeGreaterThan(coarse)
    expect(tiny).toBeGreaterThanOrEqual(fine)
    expect(fine).toBeGreaterThanOrEqual(128)
  })

  it('keeps continuous corners well above the old faceted 8-sample floor', () => {
    expect(continuousCornerSampleCount(20, 0.9)).toBeGreaterThanOrEqual(16)
    expect(continuousCornerSampleCount(40, 1)).toBeGreaterThan(continuousCornerSampleCount(10, 0.5))
  })
})
