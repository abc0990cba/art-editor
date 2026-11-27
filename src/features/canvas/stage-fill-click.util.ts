/**
 * Pointer-down fill routing: construction boards stamp the symmetry orbit as a region; lattice docs
 * flood or paint a scoped seed set.
 */
import type { ArrangementSpec } from '../../engine/arrangement/index.ts'
import type { SymmetryState } from '../../engine/core/doc.ts'
import type { RadialOpts } from '../../engine/effects/symmetry.ts'
import { arrangementFillPieces } from './stage-arrangement.util.ts'

export interface FillClickArgs {
  idx: number
  x: number
  y: number
  color: string
  arrangement: boolean
  arrangementSpec: ArrangementSpec | null
  symmetry: SymmetryState
  radialOpts?: RadialOpts
  fillSeeds: (idx: number) => number[] | null
  expand: (idx: number) => number[]
  paintFillRegion: (seeds: readonly number[], color: string) => void
  fillAt: (seeds: readonly number[], color: string) => void
}

/** Apply a fill click (selection re-fill is handled by the caller). */
export function applyFillClick(a: FillClickArgs): void {
  if (a.arrangement && a.arrangementSpec) {
    const pieces = arrangementFillPieces(a.arrangementSpec, a.x, a.y, a.symmetry, a.radialOpts)
    if (pieces.length > 0) a.paintFillRegion(pieces, a.color)
    return
  }
  const seeds = a.fillSeeds(a.idx)
  if (seeds) a.paintFillRegion(seeds, a.color)
  else a.fillAt(a.expand(a.idx), a.color)
}
