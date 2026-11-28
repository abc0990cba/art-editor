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
  it('keeps edge-adjacent rhomb unions geometric under Outline for every connectivity', () => {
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
    const outlinedEdge = arrangementBuildGeometry(
      { ...base, renderMode: 'outline', connectivity: 'edge' },
      spec,
      cells,
      ['#f44'],
    )
    const outlinedCorner = arrangementBuildGeometry(
      { ...base, renderMode: 'outline', connectivity: 'corner' },
      spec,
      cells,
      ['#f44'],
    )
    const bridged = arrangementBuildGeometry(
      { ...base, renderMode: 'outline', connectivity: 'corner-bridge' },
      spec,
      cells,
      ['#f44'],
    )
    // No vertex-only junctions → all connectivity modes share the same steel-filleted silhouette
    expect(outlinedEdge.length).toBe(1)
    expect(outlinedCorner[0]?.d).toEqual(outlinedEdge[0]?.d)
    expect(bridged[0]?.d).toEqual(outlinedEdge[0]?.d)
    expect(outlinedEdge[0]?.d.split('M')).toHaveLength(2)
    // Constant-R fillets emit circular arcs
    expect(outlinedEdge[0]?.d).toMatch(/A[\d.]+ [\d.]+ /)
    const mb = arrangementBuildGeometry(
      { ...base, renderMode: 'metaball', connectivity: 'edge' },
      spec,
      cells,
      ['#f44'],
    )
    expect(mb.filter((p) => p.d.length > 0)).toHaveLength(1)
  })

  it('Via corner and Corner+Bridge join diagonal cells; bridge deepens the web', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    const hitA = arrangementHitPieces(spec, 12, 12)
    const hitB = arrangementHitPieces(spec, 37, 37)
    expect(hitA).not.toBeNull()
    expect(hitB).not.toBeNull()
    const a = hitA!.pieces[0]!
    const b = hitB!.pieces[0]!
    cells[a] = 1
    cells[b] = 1
    const base = {
      ...defaultDoc(),
      docKind: 'arrangement' as const,
      arrangement: spec,
      cells,
      palette: ['#def'],
      renderMode: 'outline' as const,
      style: { ...defaultDoc().style, convexRadius: 0.2, concaveRadius: 0.25 },
    }
    const edge = arrangementBuildGeometry({ ...base, connectivity: 'edge' }, spec, cells, ['#def'])
    const corner = arrangementBuildGeometry({ ...base, connectivity: 'corner' }, spec, cells, [
      '#def',
    ])
    const bridged = arrangementBuildGeometry(
      { ...base, connectivity: 'corner-bridge' },
      spec,
      cells,
      ['#def'],
    )
    expect(edge[0]?.d).not.toEqual(corner[0]?.d)
    expect(corner[0]?.d).not.toEqual(bridged[0]?.d)
    // Edge keeps two components; corner/bridge fuse into one continuous filleted outline
    expect(edge[0]!.d.split('M').length).toBeGreaterThan(corner[0]!.d.split('M').length)
    expect(corner[0]?.d).toMatch(/A[\d.]+ [\d.]+ /)
    expect(bridged[0]?.d).toMatch(/A[\d.]+ [\d.]+ /)
  })
})
