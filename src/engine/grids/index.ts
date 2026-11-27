import type { Doc, Link } from '../core/doc.ts'
import type { Pt } from '../geometry/marching-squares.ts'
import { makeGrid } from './lattice.ts'

export { gridCoveragePoly } from './coverage.ts'
export { makeGrid } from './lattice.ts'

export type GridType =
  | 'square'
  | 'hex'
  | 'hexFlat'
  | 'triangle'
  | 'rhombille'
  | 'radial'
  | 'diamond'
  | 'iso'
  | 'brick'
  | 'octasquare'

export const GRID_TYPES: GridType[] = [
  'square',
  'hex',
  'hexFlat',
  'triangle',
  'rhombille',
  'radial',
  'diamond',
  'iso',
  'brick',
  'octasquare',
]

/**
 * Cell lattice for a grid type. Square keeps the historical cols×rows lattice used by the square
 * pipelines; the other grids expose per-cell centers, polygons, hit-testing and generic
 * edge-neighbor maps so tools and rendering work on any cell shape.
 */
export interface Grid {
  type: GridType
  cols: number
  rows: number
  w: number
  h: number
  count: number
  center(i: number): Pt
  polygon(i: number): Pt[]
  cellAt(x: number, y: number): number
  /**
   * Native index translation by whole lattice steps: cell i moved (dx, dy) in lattice column/row
   * space, -1 when it leaves the grid. Compound lattices (rhombille, octasquare) implement it
   * because their indices are not row-major buffer positions; optional — row-major lattices
   * translate through the plain square-buffer math.
   */
  translate?(i: number, dx: number, dy: number): number
  edgeNeighbors(i: number): number[]
  /** Polar coordinates of the cell center relative to the canvas center (fill scopes) */
  radiusOf(i: number): number
  angleOf(i: number): number
  /** Radial grids only: [ring index, sector index in the ring, sector count of the ring] */
  ringSectorOf?(i: number): [number, number, number]
}

/**
 * Square lattice in its canonical orientation. Square-buffer pipelines (selection moves,
 * transforms, texture effects, connectivity, brush tips, repeat symmetry) index the flat cols×rows
 * buffer directly and apply only to it; a rotated square renders and paints through the generic
 * lattice paths like every other grid. Modular docs keep `gridType: 'square'` for IO defaults but
 * paint in track-slot world space — they are never plain-square for preview/effect fast paths.
 */
export function isPlainSquare(doc: Pick<Doc, 'gridType' | 'gridRotation' | 'docKind'>): boolean {
  if (doc.docKind === 'modular' || doc.docKind === 'arrangement') return false
  return doc.gridType === 'square' && (doc.gridRotation ?? 0) % 360 === 0
}

/** Canvas extent of a document grid; a rotated grid spans the bounding box of the turned rect. */
export function docSize(
  type: GridType,
  cols: number,
  rows: number,
  rotation = 0,
): { w: number; h: number } {
  const g = makeGrid(type, cols, rows, false, rotation)
  return { w: g.w, h: g.h }
}

/**
 * The document's own lattice at its current dims and rotation — the grid handed to graph evaluation
 * and shared wherever a per-doc `makeGrid` call would repeat the same five arguments.
 */
export function docGrid(
  doc: Pick<Doc, 'gridType' | 'cols' | 'rows' | 'radialEven' | 'gridRotation'>,
): Grid {
  return makeGrid(
    doc.gridType,
    doc.cols,
    doc.rows,
    doc.gridType === 'radial' && doc.radialEven,
    doc.gridRotation ?? 0,
  )
}

/**
 * Grid-native coordinates of one cell for the cursor readout: square → doc-cell x/y, hex → axial
 * q/r (the cube-rounding pair cellAt maps from), triangle → row/col with the ▲/▼ orientation,
 * radial → ring and sector, each with its total. Language-neutral labels; the zoom plate renders
 * them monospaced.
 */
export function cellCoordLabel(grid: Grid, idx: number, bufferCols = 0): string {
  if (grid.type === 'square') {
    const cols = bufferCols || grid.cols
    const sub = cols / grid.cols
    const bx = idx % cols
    const by = Math.floor(idx / cols)
    return `x:${Math.floor(bx / sub)} y:${Math.floor(by / sub)}`
  }
  if (grid.type === 'hex') {
    const row = Math.floor(idx / grid.cols)
    const col = idx % grid.cols
    // odd-r offset → axial, the exact inverse of cellAt's col = q + floor((row - row%2) / 2)
    return `q:${col - (row - (row % 2)) / 2} r:${row}`
  }
  if (grid.type === 'hexFlat') {
    const col = idx % grid.cols
    const row = Math.floor(idx / grid.cols)
    // odd-q offset → axial, the exact inverse of cellAt's row = r + (col - col%2) / 2
    return `q:${col} r:${row - (col - (col % 2)) / 2}`
  }
  if (grid.type === 'rhombille') {
    const hex = Math.floor(idx / 3)
    const col = hex % grid.cols
    const row = Math.floor(hex / grid.cols)
    const q = col - (row - (row % 2)) / 2
    return `q:${q} r:${row} ${'ABC'[idx % 3]}`
  }
  if (grid.type === 'triangle') {
    const row = Math.floor(idx / grid.cols)
    const col = idx % grid.cols
    return `row:${row} col:${col} ${(col + row) % 2 === 0 ? '▲' : '▼'}`
  }
  if (grid.type === 'diamond' || grid.type === 'iso' || grid.type === 'brick') {
    const row = Math.floor(idx / grid.cols)
    const col = idx % grid.cols
    return `col:${col} row:${row}`
  }
  if (grid.type === 'octasquare') {
    const octs = grid.cols * grid.rows
    if (idx < octs) {
      return `oct:${idx % grid.cols} ${Math.floor(idx / grid.cols)}`
    }
    const j = idx - octs
    return `gap:${j % (grid.cols - 1)} ${Math.floor(j / (grid.cols - 1))}`
  }
  const rs = grid.ringSectorOf?.(idx)
  return rs ? `ring:${rs[0]}/${grid.rows} sector:${rs[1]}/${rs[2]}` : `i:${idx}`
}

function normalized(p: Pt, fromW: number, fromH: number, toW: number, toH: number): Pt {
  return { x: (p.x / fromW) * toW, y: (p.y / fromH) * toH }
}

function endpointPoint(l: Link, which: 'a' | 'b', grid: Grid, square: boolean): Pt {
  if (square) {
    return which === 'a' ? { x: l.ax + 0.5, y: l.ay + 0.5 } : { x: l.bx + 0.5, y: l.by + 0.5 }
  }
  return grid.center(which === 'a' ? l.ax : l.bx)
}

/**
 * Everything a grid conversion needs: the new→old cell index map plus both grids, shared by the
 * flat convertGridDoc and the scene-tree remap (engine/scene.ts).
 */
export interface GridConvertMap {
  /** New cell index → old cell index, -1 when the new cell has no source */
  map: Int32Array
  oldGrid: Grid
  newGrid: Grid
  oldSquare: boolean
  toSquare: boolean
  toCols: number
  toRows: number
  toEven: boolean
}

/** Build the sampling map for converting a document to another grid type/size. */
export function gridConvertMap(
  doc: Pick<Doc, 'gridType' | 'cols' | 'rows' | 'sub' | 'radialEven'>,
  gridType: GridType,
  cols?: number,
  rows?: number,
  even?: boolean,
): GridConvertMap {
  const toCols = cols ?? doc.cols
  const toRows = rows ?? doc.rows
  const toEven = gridType === 'radial' ? (even ?? doc.radialEven) : false
  const oldSquare = doc.gridType === 'square'
  const oldCols = oldSquare ? doc.cols * doc.sub : doc.cols
  const oldRows = oldSquare ? doc.rows * doc.sub : doc.rows
  const oldGrid = makeGrid(
    doc.gridType,
    oldCols,
    oldRows,
    doc.gridType === 'radial' && doc.radialEven,
  )
  const newGrid = makeGrid(gridType, toCols, toRows, toEven)
  const map = new Int32Array(newGrid.count).fill(-1)
  for (let i = 0; i < newGrid.count; i++) {
    const c = normalized(newGrid.center(i), newGrid.w, newGrid.h, oldGrid.w, oldGrid.h)
    map[i] = oldGrid.cellAt(c.x, c.y)
  }
  return {
    map,
    oldGrid,
    newGrid,
    oldSquare,
    toSquare: gridType === 'square',
    toCols,
    toRows,
    toEven,
  }
}

/** Map one connector onto the target grid; null = collapsed or out of the grid. */
export function convertLink(l: Link, m: GridConvertMap): Link | null {
  const pa = normalized(
    endpointPoint(l, 'a', m.oldGrid, m.oldSquare),
    m.oldGrid.w,
    m.oldGrid.h,
    m.newGrid.w,
    m.newGrid.h,
  )
  const pb = normalized(
    endpointPoint(l, 'b', m.oldGrid, m.oldSquare),
    m.oldGrid.w,
    m.oldGrid.h,
    m.newGrid.w,
    m.newGrid.h,
  )
  const ia = m.newGrid.cellAt(pa.x, pa.y)
  const ib = m.newGrid.cellAt(pb.x, pb.y)
  if (ia < 0 || ib < 0 || ia === ib) return null
  if (m.toSquare) {
    const acol = ia % m.toCols
    const arow = Math.floor(ia / m.toCols)
    const bcol = ib % m.toCols
    const brow = Math.floor(ib / m.toCols)
    return { ax: acol, ay: arow, bx: bcol, by: brow, v: l.v, obj: l.obj }
  }
  return { ax: ia, ay: 0, bx: ib, by: 0, v: l.v, obj: l.obj }
}

/** Rebuild cells/links for a different grid type or size, sampling the old artwork. */
export function convertGridDoc(
  doc: Doc,
  gridType: GridType,
  cols?: number,
  rows?: number,
  even?: boolean,
): Doc {
  const m = gridConvertMap(doc, gridType, cols, rows, even)
  const cells = new Uint16Array(m.newGrid.count)
  const cellObj = doc.cellObj ? new Uint32Array(m.newGrid.count) : null
  for (let i = 0; i < m.newGrid.count; i++) {
    const j = m.map[i]
    if (j >= 0) {
      cells[i] = doc.cells[j]
      if (cellObj && doc.cellObj) cellObj[i] = doc.cellObj[j]
    }
  }

  const links: Link[] = []
  for (const l of doc.links) {
    const mapped = convertLink(l, m)
    if (mapped) links.push(mapped)
  }

  return {
    ...doc,
    gridType,
    cols: m.toCols,
    rows: m.toRows,
    sub: m.toSquare ? doc.sub : 1,
    radialEven: m.toEven,
    cells,
    cellObj,
    links,
  }
}
