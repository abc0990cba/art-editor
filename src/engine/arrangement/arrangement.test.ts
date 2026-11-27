import { describe, expect, it } from 'vitest'

import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  arrangementHitPieces,
  buildArrangement,
  buildGrid,
  clearArrangementCache,
  DEFAULT_ARRANGEMENT_GRID,
  defaultArrangementSpec,
  gridById,
  makeLayer,
  parseArrangementSpec,
  remeshCells,
  cellsToArrangementMap,
  arrangementMapToCells,
} from './index.ts'

describe('arrangement', () => {
  it('builds faces for circles-in-squares with zero Euler defect', () => {
    clearArrangementCache()
    const prims = buildGrid(DEFAULT_ARRANGEMENT_GRID)
    const arr = buildArrangement(prims)
    expect(arr.defect).toBe(0)
    expect(arr.faces.length).toBeGreaterThan(10)
  })

  it('hit-tests a point inside a circle cell', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('circles-in-squares')
    const hit = arrangementHitPieces(spec, 10, 10)
    expect(hit).not.toBeNull()
    expect(hit!.pieces.length).toBeGreaterThan(0)
  })

  it('allocates a paint buffer matching basis face count', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    expect(dims.paintCount).toBe(dims.cols * dims.rows)
    expect(dims.paintCount).toBeGreaterThan(1)
  })

  it('merges filled faces into styled paths', () => {
    clearArrangementCache()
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

  it('accepts step and corner params for circles-in-squares', () => {
    clearArrangementCache()
    const fine = buildGrid('circles-in-squares', { step: 15, corner: 4, alt: 0 })
    const coarse = buildGrid('circles-in-squares', { step: 30, corner: 12, alt: 0 })
    expect(fine.length).toBeGreaterThan(coarse.length)
    // partial corner → centre circle + four corner circles per cell
    const circs = fine.filter((g) => g.kind === 'circle')
    expect(circs.length).toBeGreaterThan(0)
    expect(circs.some((g) => g.role === 'center')).toBe(true)
    expect(circs.some((g) => g.role === 'corner')).toBe(true)
  })

  it('builds alternating wide/gutter square tracks when alt=1', () => {
    clearArrangementCache()
    const guides = buildGrid('square', { alt: 1, wide: 30, gutter: 10, step: 15 })
    expect(guides.every((g) => g.kind === 'seg')).toBe(true)
    expect(guides.length).toBeGreaterThan(4)
  })

  it('places centre + four corner circles in wide, narrow, and corridor cells', () => {
    clearArrangementCache()
    const guides = buildGrid('circles-in-squares', {
      alt: 1,
      wide: 40,
      gutter: 10,
      corner: 12,
      cornerNarrow: 3,
      step: 20,
    })
    const circs = guides.filter((g) => g.kind === 'circle')
    // every track cell (incl. corridors) → ≥1 centre + up to 4 corners
    expect(circs.filter((g) => g.role === 'center').length).toBeGreaterThan(10)
    expect(circs.filter((g) => g.role === 'corner').length).toBeGreaterThan(40)
    expect(guides.some((g) => g.role === 'track')).toBe(true)
  })

  it('max corner keeps centre circles; wapple centre is a polyline plus corner circles', () => {
    clearArrangementCache()
    const asCircle = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      corner: 20,
      cornerStyle: 0,
    })
    const centres = asCircle.filter((g) => g.kind === 'circle' && g.role === 'center')
    // 240/40 = 6 cells per side → 36 inscribed centre circles
    expect(centres.length).toBe(36)
    expect(centres.every((g) => g.kind === 'circle' && g.r === 20)).toBe(true)
    const apple = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      corner: 12,
      cornerStyle: 1,
    })
    expect(apple.some((g) => g.kind === 'seg' && g.role === 'center')).toBe(true)
    expect(apple.filter((g) => g.kind === 'circle' && g.role === 'corner').length).toBeGreaterThan(
      0,
    )
  })

  it('parses legacy string basis into layers with defaults', () => {
    const spec = parseArrangementSpec({
      gridId: 'dial',
      basis: ['dial', 'square'],
    })
    expect(spec?.gridId).toBe('dial')
    expect(spec?.basis).toHaveLength(2)
    expect(spec?.basis[0]?.id).toBe('dial')
    expect(Object.keys(spec?.params ?? {}).length).toBeGreaterThan(0)
  })

  it('remeshes ink when params change face topology', () => {
    clearArrangementCache()
    const from = [makeLayer('square', { step: 30, alt: 0 })]
    const to = [makeLayer('square', { step: 15, alt: 0 })]
    const a = buildArrangement(buildGrid('square', { step: 30, alt: 0 }))
    const cells = new Uint16Array(a.faces.length)
    if (a.faces[0]) cells[0] = 3
    const map = remeshCells(cellsToArrangementMap(cells), from, to)
    const next = arrangementMapToCells(
      map,
      buildArrangement(buildGrid('square', { step: 15, alt: 0 })).faces.length,
    )
    expect([...next].some((v) => v === 3)).toBe(true)
  })

  it('exposes param defs for every library grid that needs knobs', () => {
    for (const g of ['square', 'circles-in-squares', 'rounded', 'dial', 'flower'] as const) {
      expect(gridById(g).params?.length).toBeGreaterThan(0)
    }
  })
})
