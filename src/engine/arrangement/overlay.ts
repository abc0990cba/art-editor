/**
 * One drawing across many grids.
 *
 * A drawing is stored against a "basis": the ordered list of grid layers (id + params) it was drawn
 * on. The guides of all those layers are laid over each other and cut into pieces.
 */
import { buildArrangement, type Arrangement } from './geometry.ts'
import { paramsEqual, paramsKey, type GridParams } from './grid-params.ts'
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

function basisKey(basis: readonly ArrangementLayer[]): string {
  return basis.map(layerKey).join('+')
}

/** The pieces made by laying the given layers over each other. */
export function arrangementFor(basis: readonly ArrangementLayer[]): Arrangement {
  const key = basisKey(basis)
  let a = arrangements.get(key)
  if (!a) {
    a = buildArrangement(basis.flatMap((layer) => buildGrid(layer.id, layer.params)))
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
): number[][] {
  const key = `${layerKey(layer)}|${basisKey(basis)}`
  let out = childCache.get(key)
  if (!out) {
    const grid = arrangementFor([layer])
    const pieces = arrangementFor(basis)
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
): Cells {
  const src = arrangementFor(from)
  const dst = arrangementFor(to)
  const out: Cells = {}
  for (const f of dst.faces) {
    const colour = cells[src.locate(f.point[0], f.point[1])]
    if (colour !== undefined) out[f.id] = colour
  }
  return out
}

function coarsen(
  cells: Cells,
  from: readonly ArrangementLayer[],
  to: readonly ArrangementLayer[],
): Cells | null {
  const src = arrangementFor(from)
  const dst = arrangementFor(to)
  const seen = new Map<number, string | undefined>()
  for (const f of src.faces) {
    const target = dst.locate(f.point[0], f.point[1])
    if (target < 0) return null
    const colour = cells[f.id]
    if (!seen.has(target)) seen.set(target, colour)
    else if (seen.get(target) !== colour) return null
  }
  const out: Cells = {}
  for (const [id, colour] of seen) if (colour !== undefined) out[id] = colour
  return out
}

function layersEqual(a: ArrangementLayer, b: ArrangementLayer): boolean {
  return a.id === b.id && paramsEqual(a.params, b.params)
}

/**
 * Re-express a drawing so that `layer` is part of its basis, and drop any other layer the drawing
 * no longer depends on. The picture does not change.
 */
export function rebase(
  cells: Cells,
  basis: readonly ArrangementLayer[],
  layer: ArrangementLayer,
): { basis: ArrangementLayer[]; cells: Cells } {
  if (Object.keys(cells).length === 0) return { basis: [layer], cells: {} }

  let nextBasis = [...basis]
  let nextCells = cells
  if (!nextBasis.some((b) => layersEqual(b, layer))) {
    const wider = [...nextBasis, layer]
    nextCells = refine(nextCells, nextBasis, wider)
    nextBasis = wider
  }
  for (const entry of [...nextBasis]) {
    if (layersEqual(entry, layer)) continue
    const without = nextBasis.filter((b) => !layersEqual(b, entry))
    const coarser = coarsen(nextCells, nextBasis, without)
    if (coarser) {
      nextBasis = without
      nextCells = coarser
    }
  }
  return { basis: nextBasis, cells: nextCells }
}

/** Remap ink when the same logical basis topology is rebuilt with new params. */
export function remeshCells(
  cells: Cells,
  from: readonly ArrangementLayer[],
  to: readonly ArrangementLayer[],
): Cells {
  if (Object.keys(cells).length === 0) return {}
  return refine(cells, from, to)
}

export function makeLayer(id: string, raw?: GridParams): ArrangementLayer {
  return { id, params: paramsForGrid(id, raw) }
}
