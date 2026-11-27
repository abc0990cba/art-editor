/**
 * One drawing across many grids.
 *
 * A drawing is stored against a "basis": the ordered list of grid layers (id + params) it was drawn
 * on. The guides of all those layers are laid over each other and cut into pieces.
 */
import {
  BOARD,
  buildArrangement,
  clampBoardSize,
  DEFAULT_BOARD_SIZE,
  scalePrimitives,
  type Arrangement,
  type Primitive,
} from './geometry.ts'
import { paramsKey, type GridParams } from './grid-params.ts'
import { buildGrid, paramsForGrid } from './grids.ts'

/** Piece id -> colour. */
export type Cells = Record<number, string>

/** One construction layer: a library grid id with resolved/override params. */
export interface ArrangementLayer {
  id: string
  params: GridParams
}

const arrangements = new Map<string, Arrangement>()

export function layerKey(layer: ArrangementLayer): string {
  return `${layer.id}:${paramsKey(layer.params)}`
}

function basisKey(basis: readonly ArrangementLayer[], boardSize: number): string {
  return `${boardSize}|${basis.map(layerKey).join('+')}`
}

/** Library guides scaled from the reference BOARD onto the project plate. */
export function guidesForLayer(layer: ArrangementLayer, boardSize: number): Primitive[] {
  const size = clampBoardSize(boardSize)
  return scalePrimitives(buildGrid(layer.id, layer.params), size / BOARD)
}

/** The pieces made by laying the given layers over each other on a square board of `boardSize`. */
export function arrangementFor(
  basis: readonly ArrangementLayer[],
  boardSize: number = DEFAULT_BOARD_SIZE,
): Arrangement {
  const size = clampBoardSize(boardSize)
  const key = basisKey(basis, size)
  let a = arrangements.get(key)
  if (!a) {
    const prims = basis.flatMap((layer) => guidesForLayer(layer, size))
    a = buildArrangement(prims, size)
    arrangements.set(key, a)
  }
  return a
}

/** Drop cached arrangements (after library edits in tests). */
export function clearArrangementCache(): void {
  arrangements.clear()
  childCache.clear()
}

const childCache = new Map<string, number[][]>()

/** For each cell of one layer, the pieces of the basis that lie inside it. */
export function piecesByCell(
  layer: ArrangementLayer,
  basis: readonly ArrangementLayer[],
  boardSize: number = DEFAULT_BOARD_SIZE,
): number[][] {
  const size = clampBoardSize(boardSize)
  const key = `${layerKey(layer)}|${basisKey(basis, size)}`
  let out = childCache.get(key)
  if (!out) {
    const grid = arrangementFor([layer], size)
    const pieces = arrangementFor(basis, size)
    out = grid.faces.map(() => [])
    for (const f of pieces.faces) {
      const cell = grid.locate(f.point[0], f.point[1])
      if (cell >= 0) out[cell]!.push(f.id)
    }
    childCache.set(key, out)
  }
  return out
}

function refine(
  cells: Cells,
  from: readonly ArrangementLayer[],
  to: readonly ArrangementLayer[],
  fromSize: number,
  toSize: number,
): Cells {
  const src = arrangementFor(from, fromSize)
  const dst = arrangementFor(to, toSize)
  // map dst sample points back onto the source plate when the project canvas resized
  const sx = fromSize / toSize
  const out: Cells = {}
  for (const f of dst.faces) {
    const colour = cells[src.locate(f.point[0] * sx, f.point[1] * sx)]
    if (colour !== undefined) out[f.id] = colour
  }
  return out
}

/**
 * Remap ink when the basis topology rebuilds (param tweak) or the project board size changes. Pass
 * distinct `fromSize`/`toSize` when only the canvas grows or shrinks.
 */
export function remeshCells(
  cells: Cells,
  from: readonly ArrangementLayer[],
  to: readonly ArrangementLayer[],
  fromSize: number = DEFAULT_BOARD_SIZE,
  toSize: number = fromSize,
): Cells {
  if (Object.keys(cells).length === 0) return {}
  return refine(cells, from, to, clampBoardSize(fromSize), clampBoardSize(toSize))
}

export function makeLayer(id: string, raw?: GridParams): ArrangementLayer {
  return { id, params: paramsForGrid(id, raw) }
}
