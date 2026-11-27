/**
 * Arrangement (CreateX-style) mode: guides of segments/circles cut the board into faces; painting
 * fills those faces. Geometry is adapted from Gridmark (MIT).
 */
export { buildArrangement } from './geometry.ts'
export { GRIDS, gridById } from './grids.ts'
export { rebase } from './overlay.ts'
export {
  DEFAULT_ARRANGEMENT_GRID,
  arrangementBufferDims,
  arrangementExtent,
  defaultArrangementSpec,
  parseArrangementSpec,
  type ArrangementSpec,
} from './spec.ts'
export {
  arrangementGuidePrimitives,
  arrangementHitPieces,
  arrangementHoverPath,
  arrangementMapToCells,
  cellsToArrangementMap,
} from './paint.ts'
export { arrangementBuildGeometry, arrangementOverlayPath } from './render.ts'
