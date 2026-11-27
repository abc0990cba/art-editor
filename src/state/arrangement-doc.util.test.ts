import { describe, expect, it } from 'vitest'

import {
  clearArrangementCache,
  DEFAULT_BOARD_SIZE,
  defaultArrangementSpec,
} from '../engine/arrangement/index.ts'
import { defaultArrangementDoc } from '../engine/core/doc.ts'
import { buildGeometry } from '../engine/geometry/index.ts'
import {
  docClearedArrangement,
  docWithActiveArrangementLayer,
  docWithArrangementBoardSize,
  docWithArrangementGrid,
  ensureArrangementLayerBindings,
} from './arrangement-doc.util.ts'
import { commitStroke } from './store-internals.util.ts'

describe('arrangement scene layers', () => {
  it('creates a new scene layer on each grid switch and keeps prior ink', () => {
    clearArrangementCache()
    let doc = ensureArrangementLayerBindings(defaultArrangementDoc('square'))
    expect(doc.layers).toHaveLength(1)
    expect(doc.layers![0]!.arrangement?.gridId).toBe('square')

    const painted = commitStroke(doc, doc.layers![0]!.id, new Set(), new Map([[0, 3]]), [])
    expect(painted).not.toBeNull()
    doc = painted!

    const onDial = docWithArrangementGrid(doc, 'dial')
    expect(onDial).not.toBeNull()
    expect(onDial!.layers).toHaveLength(2)
    expect(onDial!.arrangement?.gridId).toBe('dial')
    expect([...onDial!.cells].every((v) => v === 0)).toBe(true)
    const squareLayer = onDial!.layers!.find((l) => l.arrangement?.gridId === 'square')
    expect(squareLayer?.children.some((c) => c.kind === 'obj' && c.cells.get(0) === 3)).toBe(true)

    const underlay = buildGeometry(onDial!)
    expect(underlay.paths.length).toBeGreaterThan(0)

    const onFlower = docWithArrangementGrid(onDial!, 'flower')
    expect(onFlower!.layers).toHaveLength(3)
    expect([...onFlower!.cells].every((v) => v === 0)).toBe(true)
  })

  it('activates a layer binding when selecting it in the layers panel', () => {
    clearArrangementCache()
    let doc = ensureArrangementLayerBindings(defaultArrangementDoc('square'))
    doc = commitStroke(doc, doc.layers![0]!.id, new Set(), new Map([[0, 2]]), [])!
    doc = docWithArrangementGrid(doc, 'dial')!
    const squareId = doc.layers!.find((l) => l.arrangement?.gridId === 'square')!.id
    const back = docWithActiveArrangementLayer(doc, squareId)
    expect(back).not.toBeNull()
    expect(back!.arrangement?.gridId).toBe('square')
    expect(back!.arrangement?.activeSceneLayerId).toBe(squareId)
    expect(back!.cells[0]).toBe(2)
  })

  it('allows a second layer with the same grid type', () => {
    clearArrangementCache()
    let doc = ensureArrangementLayerBindings(defaultArrangementDoc('square'))
    doc = docWithArrangementGrid(doc, 'dial')!
    // switch back to square → new square layer (not restore)
    doc = docWithArrangementGrid(doc, 'square')!
    expect(doc.layers!.filter((l) => l.arrangement?.gridId === 'square')).toHaveLength(2)
  })

  it('keeps board size across switches and clears to one empty layer', () => {
    clearArrangementCache()
    let doc = ensureArrangementLayerBindings(defaultArrangementDoc('square', DEFAULT_BOARD_SIZE))
    expect(doc.arrangement?.boardSize).toBe(DEFAULT_BOARD_SIZE)
    doc = docWithArrangementGrid(doc, 'dial')!
    expect(doc.arrangement?.boardSize).toBe(DEFAULT_BOARD_SIZE)
    const resized = docWithArrangementBoardSize(doc, 800)
    expect(resized!.arrangement?.boardSize).toBe(800)
    const cleared = docClearedArrangement(resized!)
    expect(cleared!.layers).toHaveLength(1)
    expect(cleared!.layers![0]!.children).toHaveLength(0)
  })

  it('seeds a binding on the default arrangement spec path', () => {
    clearArrangementCache()
    const raw = {
      ...defaultArrangementDoc('square'),
      arrangement: defaultArrangementSpec('square'),
      layers: null,
    }
    const doc = ensureArrangementLayerBindings(raw)
    expect(doc.layers).toHaveLength(1)
    expect(doc.layers![0]!.arrangement?.gridId).toBe('square')
  })
})
