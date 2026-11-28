import { describe, expect, it } from 'vitest'

import { defaultDoc } from '../core/doc.ts'
import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  arrangementHitPieces,
  clearArrangementCache,
  defaultArrangementSpec,
} from './index.ts'

describe('arrangement style render (diamond / compound)', () => {
  it('keeps edge-adjacent rhomb unions geometric; Via corner matches edge when no vertex joins', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('diamond')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    // Probe for an edge-adjacent pair: edge-union outline is a single subpath (one M)
    let a = -1
    let b = -1
    const n = spec.boardSize
    outer: for (let y = n * 0.35; y < n * 0.65; y += 8) {
      for (let x = n * 0.35; x < n * 0.65; x += 8) {
        const ha = arrangementHitPieces(spec, x, y)
        if (!ha) continue
        for (const [dx, dy] of [
          [6, 0],
          [0, 6],
          [6, 6],
          [-6, 6],
        ] as const) {
          const hb = arrangementHitPieces(spec, x + dx, y + dy)
          if (!hb) continue
          const ia = ha.pieces[0]!
          const ib = hb.pieces[0]!
          if (ia === ib) continue
          const probe = new Uint16Array(dims.paintCount)
          probe[ia] = 1
          probe[ib] = 1
          const d = arrangementBuildGeometry(
            {
              ...defaultDoc(),
              docKind: 'arrangement',
              arrangement: spec,
              cells: probe,
              palette: ['#f44'],
              renderMode: 'outline',
              connectivity: 'edge',
              style: { ...defaultDoc().style, convexRadius: 0, concaveRadius: 0 },
            },
            spec,
            probe,
            ['#f44'],
          )[0]?.d
          if (d && d.split('M').length === 2) {
            a = ia
            b = ib
            break outer
          }
        }
      }
    }
    expect(a).toBeGreaterThanOrEqual(0)
    expect(b).toBeGreaterThanOrEqual(0)
    cells[a] = 1
    cells[b] = 1
    const base = {
      ...defaultDoc(),
      docKind: 'arrangement' as const,
      arrangement: spec,
      cells,
      palette: ['#f44'],
      style: { ...defaultDoc().style, convexRadius: 0.25, concaveRadius: 0.15, radius: 0 },
      metaball: { ...defaultDoc().metaball, strength: 10 },
    }
    const outlined = arrangementBuildGeometry(
      { ...base, renderMode: 'outline', connectivity: 'corner' },
      spec,
      cells,
      ['#f44'],
    )
    const outlinedEdge = arrangementBuildGeometry(
      { ...base, renderMode: 'outline', connectivity: 'edge' },
      spec,
      cells,
      ['#f44'],
    )
    expect(outlined.length).toBe(1)
    expect(outlined[0]?.d).toEqual(outlinedEdge[0]?.d)
    expect(outlined[0]?.d.split('M')).toHaveLength(2)
    const mb = arrangementBuildGeometry(
      { ...base, renderMode: 'metaball', connectivity: 'edge' },
      spec,
      cells,
      ['#f44'],
    )
    expect(mb.filter((p) => p.d.length > 0)).toHaveLength(1)
  })
})
