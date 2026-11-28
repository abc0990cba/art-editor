import { describe, expect, it } from 'vitest'

import { defaultDoc } from '../core/doc.ts'
import {
  arrangementBufferDims,
  arrangementBuildGeometry,
  arrangementHitPieces,
  arrangementStampPieceIds,
  arrangementSymmetryPieces,
  buildArrangement,
  buildGrid,
  clearArrangementCache,
  DEFAULT_ARRANGEMENT_GRID,
  defaultArrangementSpec,
  gridById,
  guideTonesForGrid,
  makeLayer,
  parseArrangementSpec,
  remeshCells,
  cellsToArrangementMap,
  arrangementMapToCells,
} from './index.ts'

describe('arrangement basics', () => {
  it('exposes pattern-specific guide tone channels and tags roles', () => {
    clearArrangementCache()
    expect(guideTonesForGrid('square').map((c) => c.role)).toEqual(['track'])
    expect(guideTonesForGrid('circles-in-squares').map((c) => c.role)).toEqual([
      'track',
      'corner',
      'center',
    ])
    expect(guideTonesForGrid('dial').map((c) => c.role)).toEqual(['track', 'center'])
    expect(guideTonesForGrid('flower').map((c) => c.role)).toEqual(['center'])
    const dial = buildGrid('dial')
    expect(dial.some((g) => g.role === 'track')).toBe(true)
    expect(dial.some((g) => g.role === 'center')).toBe(true)
    expect(buildGrid('square').every((g) => g.role === 'track')).toBe(true)
  })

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
})

describe('arrangement paint styles', () => {
  it('merges filled faces into styled paths', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    cells[0] = 1
    cells[1] = 1
    const doc = {
      ...defaultDoc(),
      docKind: 'arrangement' as const,
      arrangement: spec,
      cells,
      palette: ['#fff'],
    }
    const paths = arrangementBuildGeometry(doc, spec, cells, ['#fff'])
    expect(paths.length).toBe(1)
    expect(paths[0]?.fill).toBe('#fff')
    expect(paths[0]?.d.length).toBeGreaterThan(0)
  })

  it('applies outline and rounded pixel styles to painted faces', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    cells[0] = 1
    cells[1] = 1
    const base = {
      ...defaultDoc(),
      docKind: 'arrangement' as const,
      arrangement: spec,
      cells,
      palette: ['#abc'],
    }
    const plain = arrangementBuildGeometry(base, spec, cells, ['#abc'])
    const rounded = arrangementBuildGeometry(
      {
        ...base,
        style: { ...base.style, radius: 0.4 },
      },
      spec,
      cells,
      ['#abc'],
    )
    const outlined = arrangementBuildGeometry(
      {
        ...base,
        renderMode: 'outline',
        style: { ...base.style, convexRadius: 0.35, concaveRadius: 0.2 },
      },
      spec,
      cells,
      ['#abc'],
    )
    expect(plain[0]?.d).not.toEqual(rounded[0]?.d)
    expect(outlined.length).toBe(1)
    expect(outlined[0]?.d.length).toBeGreaterThan(0)
    const blobs = arrangementBuildGeometry({ ...base, renderMode: 'metaball' }, spec, cells, [
      '#abc',
    ])
    expect(blobs.some((p) => p.d.length > 0)).toBe(true)
    const extruded = arrangementBuildGeometry(
      {
        ...base,
        renderMode: 'extrude',
        extrude: { ...base.extrude, depth: 2, dx: 1, dy: 1 },
      },
      spec,
      cells,
      ['#abc'],
    )
    expect(extruded.length).toBeGreaterThanOrEqual(2)
  })

  it('joins corner-touching faces under corner and corner-bridge connectivity', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const dims = arrangementBufferDims(spec)
    const cells = new Uint16Array(dims.paintCount)
    // diagonal neighbours on the scaled square mesh (share a vertex, not an edge)
    const hitA = arrangementHitPieces(spec, 12, 12)
    const hitB = arrangementHitPieces(spec, 37, 37)
    expect(hitA).not.toBeNull()
    expect(hitB).not.toBeNull()
    const a = hitA!.pieces[0]!
    const b = hitB!.pieces[0]!
    expect(a).not.toBe(b)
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
      metaball: { ...defaultDoc().metaball, strength: 8 },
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
    expect(edge[0]?.d.length).toBeGreaterThan(0)
    expect(corner[0]?.d.length).toBeGreaterThan(0)
    expect(bridged[0]?.d.length).toBeGreaterThan(0)
    expect(edge[0]?.d).not.toEqual(corner[0]?.d)
    expect(corner[0]?.d).not.toEqual(bridged[0]?.d)
    const mbEdge = arrangementBuildGeometry(
      { ...base, renderMode: 'metaball', connectivity: 'edge' },
      spec,
      cells,
      ['#def'],
    )
    const mbCorner = arrangementBuildGeometry(
      { ...base, renderMode: 'metaball', connectivity: 'corner' },
      spec,
      cells,
      ['#def'],
    )
    expect(mbEdge.some((p) => p.d.length > 0)).toBe(true)
    expect(mbCorner.some((p) => p.d.length > 0)).toBe(true)
    expect(mbEdge[0]?.d).not.toEqual(mbCorner[0]?.d)
  })
})

describe('arrangement grid params', () => {
  it('accepts step and corner params for circles-in-squares', () => {
    clearArrangementCache()
    const fine = buildGrid('circles-in-squares', {
      step: 12,
      corner: 0.4,
      inner: 0.8,
      round: 0,
      alt: 0,
    })
    const coarse = buildGrid('circles-in-squares', {
      step: 30,
      corner: 0.6,
      inner: 0.8,
      round: 0,
      alt: 0,
    })
    expect(fine.length).toBeGreaterThan(coarse.length)
    // default inner square is a sharp square (segs); corner circles are separate
    expect(fine.some((g) => g.kind === 'seg' && g.role === 'center')).toBe(true)
    expect(fine.some((g) => g.kind === 'circle' && g.role === 'corner')).toBe(true)
  })

  it('builds alternating wide/gutter square tracks when alt=1', () => {
    clearArrangementCache()
    const guides = buildGrid('square', { alt: 1, wide: 30, gutter: 10, step: 15 })
    expect(guides.every((g) => g.kind === 'seg')).toBe(true)
    expect(guides.length).toBeGreaterThan(4)
  })

  it('places inner square + four corner circles in wide, narrow, and corridor cells', () => {
    clearArrangementCache()
    const guides = buildGrid('circles-in-squares', {
      alt: 1,
      wide: 40,
      gutter: 10,
      inner: 0.8,
      round: 0,
      corner: 0.5,
      cornerNarrow: 0.25,
      step: 20,
    })
    // every track cell (incl. corridors) → inner square outline + up to 4 corner circles
    expect(guides.filter((g) => g.kind === 'seg' && g.role === 'center').length).toBeGreaterThan(40)
    expect(guides.filter((g) => g.kind === 'circle' && g.role === 'corner').length).toBeGreaterThan(
      40,
    )
    expect(guides.some((g) => g.role === 'track')).toBe(true)
  })

  it('full inner rounding becomes a circle; continuous stays a polyline; corner max is half cell', () => {
    clearArrangementCache()
    const asCircle = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      inner: 1,
      round: 1,
      corner: 1,
      cornerStyle: 0,
    })
    const centres = asCircle.filter((g) => g.kind === 'circle' && g.role === 'center')
    // 240/40 = 6 cells per side → 36 inscribed centre circles (side 40 → r 20)
    expect(centres.length).toBe(36)
    expect(centres.every((g) => g.kind === 'circle' && g.r === 20)).toBe(true)
    const corners = asCircle.filter((g) => g.kind === 'circle' && g.role === 'corner')
    // `{ corner: 1 }` must drive all four per-corner knobs (not leave them at the 0.35 schema default)
    expect(corners.every((g) => g.kind === 'circle' && g.r === 20)).toBe(true)
    const continuous = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      inner: 0.8,
      round: 0.45,
      corner: 0.5,
      cornerStyle: 1,
      smooth: 0.9,
    })
    expect(continuous.some((g) => g.kind === 'seg' && g.role === 'center')).toBe(true)
    expect(
      continuous.filter((g) => g.kind === 'circle' && g.role === 'corner').length,
    ).toBeGreaterThan(0)
    // circular partial rounding uses exact corner circles (not polyline samples)
    const partial = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      inner: 0.8,
      round: 0.35,
      corner: 0,
      cornerStyle: 0,
    })
    expect(partial.some((g) => g.kind === 'circle' && g.role === 'center')).toBe(true)
    // default cell corners stay circles; continuous cell mode emits segs instead
    const cellCont = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      inner: 0.5,
      round: 0,
      corner: 0.4,
      cellCornerStyle: 1,
      smooth: 0.9,
    })
    expect(cellCont.some((g) => g.kind === 'seg' && g.role === 'corner')).toBe(true)
    expect(cellCont.filter((g) => g.kind === 'circle' && g.role === 'corner')).toHaveLength(0)
    // per-corner radii: only TL emits a circle when the other three are zero
    const perCorner = buildGrid('circles-in-squares', {
      alt: 0,
      step: 40,
      inner: 0.4,
      round: 0,
      corner: 0,
      cornerTl: 0.5,
      cornerTr: 0,
      cornerBr: 0,
      cornerBl: 0,
      cellCornerStyle: 0,
    })
    const cornerCircles = perCorner.filter((g) => g.kind === 'circle' && g.role === 'corner')
    expect(cornerCircles).toHaveLength(36) // 6×6 cells × 1 circle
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

describe('arrangement symmetry', () => {
  it('mirrors stamp pieces across the construction board under mirrorX', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const n = spec.boardSize
    const x = 30
    const y = 40
    const none = arrangementStampPieceIds(spec, x, y, { mode: 'none', n: 6, cell: 16 })
    expect(none.length).toBeGreaterThan(0)
    const mirrored = arrangementSymmetryPieces(spec, x, y, { mode: 'mirrorX', n: 6, cell: 16 })
    expect(mirrored.length).toBeGreaterThan(none.length)
    const hit = arrangementHitPieces(spec, n - 1 - Math.round(x) + 0.5, y)
    expect(hit).not.toBeNull()
    for (const id of hit!.pieces) expect(mirrored).toContain(id)
  })

  it('fans radial copies around the board from a seed in the filled wedge', () => {
    clearArrangementCache()
    const spec = defaultArrangementSpec('square')
    const n = spec.boardSize
    // on the +x axis from board center — always inside phase-0 wedges
    const x = n / 2 + 40
    const y = n / 2
    const none = arrangementStampPieceIds(spec, x, y, { mode: 'none', n: 8, cell: 16 })
    const radial = arrangementSymmetryPieces(
      spec,
      x,
      y,
      { mode: 'radial', n: 8, cell: 16 },
      { fill: 100, phase: 0, twist: 0 },
    )
    expect(none.length).toBeGreaterThan(0)
    expect(radial.length).toBeGreaterThan(none.length)
  })
})
