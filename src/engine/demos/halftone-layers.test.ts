import { describe, expect, it } from 'vitest'

import { normalizeHalftoneLayers } from '../halftone/index.ts'
import { buildHalftoneLayersDemo } from './halftone-layers.ts'
import { DEMO_PROJECTS } from './index.ts'

describe('halftone layers demo', () => {
  it('builds nested exclusive regions with distinct lattices and a non-empty SVG', () => {
    const demo = buildHalftoneLayersDemo()
    expect(demo.source.width).toBe(220)
    expect(demo.layers).toHaveLength(4)
    const layers = normalizeHalftoneLayers(demo.layers, demo.params)
    expect(layers.map((l) => l.name)).toEqual(['Background', 'Face disk', 'Face ring', 'Eye spot'])
    expect(layers.map((l) => l.params.grid)).toEqual(['square', 'hex', 'line', 'radial'])
    expect(layers.every((l) => l.params.placement === 'lattice')).toBe(true)
    // Masks should not heavily overlap (exclusive construction).
    const masks = layers.map((l) => l.mask!)
    let overlap = 0
    const n = masks[0]!.data.length
    for (let i = 0; i < n; i++) {
      let hit = 0
      for (const m of masks) {
        if ((m.data[i] ?? 0) > 32) hit++
      }
      if (hit > 1) overlap++
    }
    expect(overlap / n).toBeLessThan(0.02)
    expect(demo.svg).toContain('viewBox="0 0 400 480"')
    expect(demo.stats).toMatchObject({ marks: expect.any(Number) })
    expect((demo.stats as { marks: number }).marks).toBeGreaterThan(40)
  })

  it('is registered as demo.halftone-layers', () => {
    const def = DEMO_PROJECTS.find((d) => d.id === 'demo.halftone-layers')
    expect(def).toBeTruthy()
    const content = def!.build()
    expect(content.kind).toBe('halftone')
    if (content.kind === 'halftone') {
      expect(content.layers).toHaveLength(4)
      expect(content.svg?.length ?? 0).toBeGreaterThan(200)
    }
  })
})
