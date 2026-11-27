import { describe, expect, it } from 'vitest'

import { defaultModularDoc } from '../core/doc.ts'
import { buildGeometry, stagingPreview } from '../geometry/index.ts'
import { isPlainSquare } from '../grids/index.ts'
import { evalSizeExpr, parseNumberList } from './dsl.ts'
import {
  frameHasArea,
  framePath,
  moduleGuidePath,
  modulePath,
  modulePlacement,
  trackGuidePath,
} from './modules.ts'
import { normalizeModularDoc } from './normalize.ts'
import { resampleModularCells } from './resample.ts'
import { expandWideOnlyCells, makeModularGrid, modularBufferDims } from './slots.ts'
import { defaultModularSquareSpec, expandTracks, tracksExtent } from './tracks.ts'
import { modularBuildGeometry } from './union.ts'

describe('modular dsl', () => {
  it('parses number lists', () => {
    expect(parseNumberList('48, 8')).toEqual([48, 8])
    expect(parseNumberList('nope')).toBeNull()
  })

  it('evaluates literals and ternaries', () => {
    expect(evalSizeExpr('48', { i: 0, n: 3, W: 48, g: 8 })).toBe(48)
    expect(evalSizeExpr('i%2==0?40:8', { i: 0, n: 4, W: 40, g: 8 })).toBe(40)
    expect(evalSizeExpr('i%2==0?40:8', { i: 1, n: 4, W: 40, g: 8 })).toBe(8)
    expect(evalSizeExpr('lerp(24,64,i/(n-1))', { i: 0, n: 2, W: 48, g: 8 })).toBe(24)
    expect(evalSizeExpr('sin(0)', { i: 0, n: 1, W: 1, g: 1 })).toBe(0)
  })

  it('rejects unsafe identifiers', () => {
    expect(evalSizeExpr('eval(1)', { i: 0, n: 1, W: 1, g: 1 })).toBeNull()
    expect(evalSizeExpr('window', { i: 0, n: 1, W: 1, g: 1 })).toBeNull()
  })
})

describe('modular tracks and slots', () => {
  it('expands alternate wide/gutter ending on wide', () => {
    const tracks = expandTracks({ wide: '48', gutter: '8' }, 3)
    expect(tracks.map((t) => [t.role, t.size])).toEqual([
      ['wide', 48],
      ['gutter', 8],
      ['wide', 48],
      ['gutter', 8],
      ['wide', 48],
    ])
    expect(tracksExtent(tracks)).toBe(48 * 3 + 8 * 2)
  })

  it('paints every track×track cell including gutters and crossings', () => {
    const grid = makeModularGrid(defaultModularSquareSpec(3, 2))
    expect(grid.slotCols).toBe(5)
    expect(grid.slotRows).toBe(3)
    expect(grid.count).toBe(15)
    expect(grid.paintCount).toBe(30)
    expect(grid.slotAt(24, 24)).toBe(0)
    expect(grid.slotAt(48 + 4, 24)).toBe(1)
    expect(grid.hitPaint(24, 24)).toBe(0) // inner module
    // outside inset module but inside track → frame
    expect(grid.hitPaint(1, 1)).toBe(grid.count + 0)
    expect(grid.neighbors(0).sort()).toEqual([1, 5])
  })

  it('places circle modules when cornerRadius is 1', () => {
    const grid = makeModularGrid({
      ...defaultModularSquareSpec(1, 1),
      module: { cornerRadius: 1, inset: 0 },
    })
    const slot = grid.box(0)!
    const p = modulePlacement(slot, grid.spec.module, grid.insetRef)
    expect(p.r).toBeCloseTo(Math.min(p.w, p.h) / 2)
    expect(frameHasArea(slot, grid.spec.module, grid.insetRef)).toBe(true)
  })

  it('module guides and track lines cover the skeleton', () => {
    const grid = makeModularGrid(defaultModularSquareSpec(2, 2))
    const mods = moduleGuidePath(grid.slots, grid.spec.module, grid.insetRef)
    expect(mods.split('M').length - 1).toBe(grid.count)
    const tracks = trackGuidePath(grid.w, grid.h, grid.colTracks, grid.rowTracks)
    expect(tracks.split('M').length - 1).toBe(grid.colTracks.length + 1 + grid.rowTracks.length + 1)
  })
})

describe('modular resample and geometry', () => {
  it('resamples dual-region ink by slot centers', () => {
    const oldSpec = defaultModularSquareSpec(2, 1)
    const oldCells = new Uint16Array(modularBufferDims(oldSpec).paintCount)
    oldCells[0] = 5
    oldCells[modularBufferDims(oldSpec).count] = 7 // frame of face 0
    const newSpec = defaultModularSquareSpec(3, 1)
    const next = resampleModularCells(oldSpec, oldCells, newSpec)
    expect(next.length).toBe(modularBufferDims(newSpec).paintCount)
    expect(next[0]).toBe(5)
    expect(next[modularBufferDims(newSpec).count]).toBe(7)
  })

  it('expands legacy wide-only buffers onto dual paint buffer', () => {
    const spec = defaultModularSquareSpec(2, 2)
    const wide = new Uint16Array([1, 2, 3, 4])
    const full = expandWideOnlyCells(spec, wide)
    expect(full.length).toBe(18) // 9 faces × 2
    const grid = makeModularGrid(spec)
    const wides = grid.slots.filter((s) => s.colRole === 'wide' && s.rowRole === 'wide')
    expect(wides.map((s) => full[s.index])).toEqual([1, 2, 3, 4])
    expect(full[1]).toBe(0)
    expect(full[grid.count + 0]).toBe(0)
  })

  it('builds paths for inner modules and outer frames', () => {
    const grid = makeModularGrid(defaultModularSquareSpec(2, 2))
    const cells = new Uint16Array(grid.paintCount)
    cells[0] = 1
    cells[grid.count] = 2 // frame of face 0
    const paths = modularBuildGeometry(grid, cells, ['#000', '#f00'])
    expect(paths).toHaveLength(2)
    expect(paths[0]?.d).toBe(modulePath(grid.box(0)!, grid.spec.module, grid.insetRef))
    expect(paths[1]?.d).toBe(framePath(grid.box(0)!, grid.spec.module, grid.insetRef))
  })

  it('skips square-cell stroke preview and stages dual-region ink', () => {
    const doc = defaultModularDoc(3, 2)
    expect(isPlainSquare(doc)).toBe(false)
    expect(doc.cells.length).toBe(modularBufferDims(doc.modular!).paintCount)
    const staging = { cells: new Map<number, number | null>([[1, 1]]) }
    expect(stagingPreview(doc, staging)).toBeNull()
    const grid = makeModularGrid(doc.modular!)
    const paths = buildGeometry(doc, staging).paths
    expect(paths).toHaveLength(1)
    expect(paths[0]?.d).toBe(modulePath(grid.box(1)!, grid.spec.module, grid.insetRef))
  })

  it('keeps gutter hit under brush size>1 (lattice snap would fold to wide)', () => {
    const grid = makeModularGrid(defaultModularSquareSpec(3, 2))
    const gutter = grid.hitPaint(48 + 4, 24)
    expect(gutter).toBe(1)
    const face = gutter % grid.count
    const bx = face % grid.slotCols
    const by = Math.floor(face / grid.slotCols)
    expect([Math.floor(bx / 2) * 2, Math.floor(by / 2) * 2]).toEqual([0, 0])
    expect([bx, by]).toEqual([1, 0])
  })

  it('normalizes face-only docs onto dual paint buffer', () => {
    const spec = defaultModularSquareSpec(3, 2)
    const dims = modularBufferDims(spec)
    const stale = {
      ...defaultModularDoc(3, 2),
      cells: new Uint16Array(dims.count),
    }
    stale.cells[0] = 1
    const fixed = normalizeModularDoc(stale)
    expect(fixed.cells.length).toBe(dims.paintCount)
    expect(fixed.cells[0]).toBe(1)
    expect(fixed.cells[dims.count]).toBe(0)
  })
})
