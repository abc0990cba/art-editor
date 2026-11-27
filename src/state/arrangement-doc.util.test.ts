import { describe, expect, it } from 'vitest'

import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  clearArrangementCache,
  defaultArrangementSpec,
} from '../engine/arrangement/index.ts'
import { defaultArrangementDoc } from '../engine/core/doc.ts'
import { docWithArrangementGrid } from './arrangement-doc.util.ts'

describe('arrangement grid layer switch', () => {
  it('parks ink on the leaving type and restores it when switching back', () => {
    clearArrangementCache()
    const from = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(from)
    const cells = new Uint16Array(dims.paintCount)
    cells[0] = 2
    const doc = {
      ...defaultArrangementDoc('square'),
      arrangement: from,
      cols: dims.cols,
      rows: dims.rows,
      cells,
    }
    const onDial = docWithArrangementGrid(doc, 'dial')
    expect(onDial).not.toBeNull()
    expect(onDial!.arrangement?.gridId).toBe('dial')
    expect(onDial!.arrangement?.gridLayers?.map((l) => l.gridId).sort()).toEqual(['dial', 'square'])
    const squareParked = onDial!.arrangement?.gridLayers?.find((l) => l.gridId === 'square')
    expect(squareParked?.cells[0]).toBe('2')
    expect([...onDial!.cells].every((v) => v === 0)).toBe(true)

    const back = docWithArrangementGrid(onDial!, 'square')
    expect(back).not.toBeNull()
    expect(back!.arrangement?.gridId).toBe('square')
    expect(back!.cells[0]).toBe(2)
    // still one layer per type — no duplicate square
    expect(back!.arrangement?.gridLayers?.filter((l) => l.gridId === 'square')).toHaveLength(1)
    const paths = arrangementBuildGeometry(back!.arrangement!, back!.cells, back!.palette)
    expect(paths.length).toBeGreaterThan(0)
  })

  it('creates an empty layer for a new type without remeshing others', () => {
    clearArrangementCache()
    const doc = defaultArrangementDoc('square')
    const next = docWithArrangementGrid(doc, 'dial')
    expect(next).not.toBeNull()
    expect(next!.arrangement?.gridLayers?.some((l) => l.gridId === 'square')).toBe(true)
    expect(next!.arrangement?.gridLayers?.find((l) => l.gridId === 'dial')?.cells).toEqual({})
  })
})
