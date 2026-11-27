/**
 * Arrangement-board symmetry: reuse lattice `symmetryPoints` on the project construction plate,
 * then hit-test each mirrored point to collect basis face ids (or visible-cell outlines for
 * hover).
 */
import { symmetryPoints, type RadialOpts, type SymMode } from '../effects/symmetry.ts'
import { arrangementFor } from './overlay.ts'
import { arrangementHitPieces, arrangementHoverPath } from './paint.ts'
import { boardSizeOf, visibleLayer, type ArrangementSpec } from './spec.ts'

/** Symmetry knobs needed to orbit a point on the construction board. */
export type ArrangementSym = { mode: SymMode; n: number; cell: number }

function clampBoard(n: number, boardN: number): number {
  return Math.max(0, Math.min(boardN - 1, Math.round(n)))
}

function boardOrbit(
  x: number,
  y: number,
  boardN: number,
  sym: ArrangementSym,
  radial?: RadialOpts,
): [number, number][] {
  return symmetryPoints(
    clampBoard(x, boardN),
    clampBoard(y, boardN),
    boardN,
    boardN,
    sym.mode,
    sym.n,
    sym.cell,
    radial,
    512,
  )
}

/**
 * Basis piece ids under the pointer and every symmetry copy on the construction board. Empty when
 * the seed is outside every face (or rejected by the radial sector gate).
 */
export function arrangementSymmetryPieces(
  spec: ArrangementSpec,
  x: number,
  y: number,
  sym: ArrangementSym,
  radial?: RadialOpts,
): number[] {
  const boardN = boardSizeOf(spec)
  const orbit = boardOrbit(x, y, boardN, sym, radial)
  if (orbit.length === 0) return []
  const seen = new Set<number>()
  const out: number[] = []
  for (const [ox, oy] of orbit) {
    const hit = arrangementHitPieces(spec, ox + 0.5, oy + 0.5)
    if (!hit) continue
    for (const id of hit.pieces) {
      if (seen.has(id)) continue
      seen.add(id)
      out.push(id)
    }
  }
  return out
}

/**
 * Merged SVG path of every visible-grid cell under the symmetry orbit of `cellId`'s interior point
 * — used for pencil/eraser hover previews.
 */
export function arrangementSymmetryHoverPath(
  spec: ArrangementSpec,
  cellId: number,
  sym: ArrangementSym,
  radial?: RadialOpts,
): string | null {
  const base = arrangementHoverPath(spec, cellId)
  if (!base || sym.mode === 'none') return base
  const layer = visibleLayer(spec)
  const boardN = boardSizeOf(spec)
  const arr = arrangementFor([layer], boardN)
  const face = arr.faces[cellId]
  if (!face) return base
  const orbit = boardOrbit(face.point[0], face.point[1], boardN, sym, radial)
  if (orbit.length <= 1) return base
  const ids: number[] = []
  const seen = new Set<number>()
  for (const [ox, oy] of orbit) {
    const id = arr.locate(ox + 0.5, oy + 0.5)
    if (id < 0 || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  if (ids.length === 0) return base
  // Prefer a single merged outline when neighbours share edges; fall back to concatenating ds.
  return arr.merge(ids) ?? ids.map((id) => arr.faces[id]?.d ?? '').join('')
}

/** Stamp helper used by the canvas staging hook (keeps the hook under its line ratchet). */
export function arrangementStampPieceIds(
  spec: ArrangementSpec,
  x: number,
  y: number,
  sym: ArrangementSym,
  radial?: RadialOpts,
): number[] {
  if (sym.mode === 'none') {
    const hit = arrangementHitPieces(spec, x, y)
    return hit?.pieces ?? []
  }
  return arrangementSymmetryPieces(spec, x, y, sym, radial)
}
