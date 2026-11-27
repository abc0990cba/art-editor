/**
 * Construction-board helpers for CanvasStage: symmetry guides sit on the project plate, and fill
 * stamps resolve face ids through the shared arrangement symmetry orbit.
 */
import {
  arrangementStampPieceIds,
  arrangementSymmetryHoverPath,
  boardSizeOf,
  DEFAULT_BOARD_SIZE,
  type ArrangementSpec,
} from '../../engine/arrangement/index.ts'
import type { SymmetryState } from '../../engine/core/doc.ts'
import type { RadialOpts } from '../../engine/effects/symmetry.ts'
import { makeGrid, type Grid } from '../../engine/grids/index.ts'

/** Lattice guide context: construction boards use a square boardSize×boardSize plate. */
export function arrangementGuideFrame(opts: {
  arrangement: boolean
  grid: Grid
  W: number
  H: number
  sub: number
  boardSize?: number
}): { grid: Grid; W: number; H: number; sub: number } {
  if (!opts.arrangement) return { grid: opts.grid, W: opts.W, H: opts.H, sub: opts.sub }
  const n = boardSizeOf({ boardSize: opts.boardSize ?? DEFAULT_BOARD_SIZE })
  return {
    grid: makeGrid('square', n, n),
    W: n,
    H: n,
    sub: 1,
  }
}

/** Basis piece ids under the pointer including the active symmetry orbit (empty when miss). */
export function arrangementFillPieces(
  spec: ArrangementSpec,
  x: number,
  y: number,
  symmetry: SymmetryState,
  radial?: RadialOpts,
): number[] {
  return arrangementStampPieceIds(spec, x, y, symmetry, radial)
}

/** Hover outline of the face under `cellId` plus every symmetry copy on the board. */
export function arrangementHoverFacePath(
  spec: ArrangementSpec | null,
  cellId: number,
  symmetry: SymmetryState,
  radial?: RadialOpts,
): string | null {
  if (!spec) return null
  return arrangementSymmetryHoverPath(spec, cellId, symmetry, radial)
}
