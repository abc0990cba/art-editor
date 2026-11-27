import { describe, expect, it } from 'vitest'

import { deserialize, serialize } from './project.ts'

describe('legacy modular project files', () => {
  it('open as a square lattice sized by the slot grid, without the modular payload', () => {
    const slotCols = 6
    const slotRows = 4
    const cells = Array.from({ length: slotCols * slotRows }, (_, i) => (i === 7 ? 2 : 0))
    const doc = deserialize({
      v: 3,
      docKind: 'modular',
      modular: { family: 'modularSquare', slotCols, slotRows },
      cols: 11,
      rows: 7,
      gridType: 'hex',
      cells,
    })
    expect(doc.docKind).toBe('lattice')
    expect(doc.gridType).toBe('square')
    expect(doc.cols).toBe(slotCols)
    expect(doc.rows).toBe(slotRows)
    expect(doc.sub).toBe(1)
    expect(doc.cells[7]).toBe(2)
    const out = serialize(doc) as unknown as Record<string, unknown>
    expect(out['modular']).toBeUndefined()
    expect(out['docKind']).toBeUndefined()
  })

  it('falls back to the stored buffer dims and drops ink that no longer fits', () => {
    const doc = deserialize({
      v: 3,
      docKind: 'modular',
      cols: 9,
      rows: 5,
      cells: Array.from({ length: 50 }, () => 1),
    })
    expect(doc.docKind).toBe('lattice')
    expect(doc.cols).toBe(9)
    expect(doc.rows).toBe(5)
    expect(doc.cells.every((v) => v === 0)).toBe(true)
  })
})
