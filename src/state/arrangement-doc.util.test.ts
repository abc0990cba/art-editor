import { describe, expect, it } from 'vitest'

import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  clearArrangementCache,
  DEFAULT_BOARD_SIZE,
  defaultArrangementSpec,
} from '../engine/arrangement/index.ts'
import { defaultArrangementDoc } from '../engine/core/doc.ts'
import { ensureScene } from '../engine/core/scene.ts'
import { buildGeometry } from '../engine/geometry/index.ts'
import { docWithArrangementBoardSize, docWithArrangementGrid } from './arrangement-doc.util.ts'
import { commitStroke } from './store-internals.util.ts'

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

  it('keeps board size across grid switches and remeshes all layers on resize', () => {
    clearArrangementCache()
    const doc = defaultArrangementDoc('square', DEFAULT_BOARD_SIZE)
    expect(doc.arrangement?.boardSize).toBe(DEFAULT_BOARD_SIZE)
    const cells = new Uint16Array(doc.cells.length)
    cells[0] = 4
    const painted = { ...doc, cells }
    const onDial = docWithArrangementGrid(painted, 'dial')
    expect(onDial!.arrangement?.boardSize).toBe(DEFAULT_BOARD_SIZE)
    const resized = docWithArrangementBoardSize(onDial!, 800)
    expect(resized).not.toBeNull()
    expect(resized!.arrangement?.boardSize).toBe(800)
    const square = resized!.arrangement?.gridLayers?.find((l) => l.gridId === 'square')
    expect(square?.cells[0]).toBe('4')
  })

  it('does not leak scene stroke faces onto a brand-new grid type', () => {
    clearArrangementCache()
    const base = ensureScene(defaultArrangementDoc('square'))
    const painted = commitStroke(base, null, new Set(), new Map([[0, 3]]), [])
    expect(painted).not.toBeNull()
    expect(painted!.cells[0]).toBe(3)

    const onDial = docWithArrangementGrid(painted!, 'dial')
    expect(onDial).not.toBeNull()
    expect(onDial!.arrangement?.gridId).toBe('dial')
    // live buffer for the unused type must stay empty — scene composite must not remap old faces
    expect([...onDial!.cells].every((v) => v === 0)).toBe(true)
    expect(onDial!.arrangement?.gridLayers?.find((l) => l.gridId === 'dial')?.cells).toEqual({})
    expect(onDial!.arrangement?.gridLayers?.find((l) => l.gridId === 'square')?.cells[0]).toBe('3')

    const geo = arrangementBuildGeometry(onDial!.arrangement!, onDial!.cells, onDial!.palette)
    // underlay from square may draw, but dial live cells contribute nothing extra via empty buffer
    expect([...onDial!.cells].some((v) => v !== 0)).toBe(false)
    void geo

    const onFlower = docWithArrangementGrid(onDial!, 'flower')
    expect(onFlower).not.toBeNull()
    expect([...onFlower!.cells].every((v) => v === 0)).toBe(true)

    // empty live scene must still draw parked underlays (no empty-layer skip)
    const underlay = buildGeometry(onDial!)
    expect(underlay.paths.length).toBeGreaterThan(0)
  })
})
