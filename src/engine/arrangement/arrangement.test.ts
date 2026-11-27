import { describe, expect, it } from 'vitest'

import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  arrangementHitPieces,
  buildArrangement,
  DEFAULT_ARRANGEMENT_GRID,
  defaultArrangementSpec,
  gridById,
} from './index.ts'

describe('arrangement', () => {
  it('builds faces for circles-in-squares with zero Euler defect', () => {
    const prims = gridById(DEFAULT_ARRANGEMENT_GRID).build()
    const arr = buildArrangement(prims)
    expect(arr.defect).toBe(0)
    expect(arr.faces.length).toBeGreaterThan(10)
  })

  it('hit-tests a point inside a circle cell', () => {
    const spec = defaultArrangementSpec('circles-in-squares')
    // centre of the top-left inscribed circle at (10,10) with r=10
    const hit = arrangementHitPieces(spec, 10, 10)
    expect(hit).not.toBeNull()
    expect(hit!.pieces.length).toBeGreaterThan(0)
  })

  it('allocates a paint buffer matching basis face count', () => {
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    expect(dims.paintCount).toBe(dims.cols * dims.rows)
    expect(dims.paintCount).toBeGreaterThan(1)
  })

  it('merges filled faces into styled paths', () => {
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    cells[0] = 1
    cells[1] = 1
    const paths = arrangementBuildGeometry(spec, cells, ['#fff'])
    expect(paths.length).toBe(1)
    expect(paths[0]?.fill).toBe('#fff')
    expect(paths[0]?.d.length).toBeGreaterThan(0)
  })
})
