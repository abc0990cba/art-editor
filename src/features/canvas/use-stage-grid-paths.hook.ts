import { useMemo } from 'react'

import type { ArrangementSpec } from '../../engine/arrangement/index.ts'
import type { Doc } from '../../engine/core/doc.ts'
import type { Grid } from '../../engine/grids/index.ts'
import { diffusionContourPath } from './diffusion-guides.util.ts'
import {
  arrangementGridLinePaths,
  cellPolygonOverlayPath,
  squareGridLines,
} from './grid-overlay.util.ts'

/** Cached grid / arrangement overlay paths for the stage paint pipeline. */
export function useStageGridPaths(opts: {
  arrangement: boolean
  arrangementSpec: ArrangementSpec | null
  isSquare: boolean
  grid: Grid
  doc: Doc
  bw: number
  bh: number
  extent: { w: number; h: number }
  gridEmphasis: number
  showDiffusionGuides: boolean
}): {
  gridOverlayPath: Path2D | null
  gridLinePaths: ReturnType<typeof squareGridLines> | null
  contourPath: Path2D | null
  showDiffusion: boolean
} {
  const {
    arrangement,
    arrangementSpec,
    isSquare,
    grid,
    doc,
    bw,
    bh,
    extent,
    gridEmphasis,
    showDiffusionGuides,
  } = opts
  const showDiffusion = showDiffusionGuides && doc.renderMode === 'metaball'
  const gridOverlayPath = useMemo(() => {
    if (arrangement) return null
    return isSquare ? null : cellPolygonOverlayPath(grid)
  }, [arrangement, isSquare, grid])
  const gridLinePaths = useMemo(() => {
    if (arrangement && arrangementSpec) return arrangementGridLinePaths(arrangementSpec)
    if (!isSquare) return null
    return squareGridLines({
      bw,
      bh,
      sub: doc.sub,
      w: extent.w,
      h: extent.h,
      emphasis: gridEmphasis,
      half: showDiffusion,
    })
  }, [arrangement, arrangementSpec, isSquare, bw, bh, doc.sub, extent, gridEmphasis, showDiffusion])
  const contourPath = useMemo(
    () => (showDiffusion ? diffusionContourPath(doc) : null),
    [showDiffusion, doc],
  )
  return { gridOverlayPath, gridLinePaths, contourPath, showDiffusion }
}
