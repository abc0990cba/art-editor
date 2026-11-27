/**
 * Arrangement (CreateX-style) mode: guides of segments/circles cut the board into faces; painting
 * fills those faces. Geometry is adapted from Gridmark (MIT).
 */
export { buildArrangement } from './geometry.ts'
export {
  GRIDS,
  buildGrid,
  defaultsForGrid,
  gridById,
  guideTonesForGrid,
  paramsForGrid,
  type GuideToneChannel,
} from './grids.ts'
export { isBinaryParam, paramsEqual, type GridParamDef, type GridParams } from './grid-params.ts'
export { clearArrangementCache, makeLayer, rebase, remeshCells } from './overlay.ts'
export {
  DEFAULT_ARRANGEMENT_GRID,
  arrangementBufferDims,
  arrangementExtent,
  defaultArrangementSpec,
  parseArrangementSpec,
  type ArrangementSpec,
  type UserArrangementGrid,
} from './spec.ts'
export {
  arrangementGuidePrimitives,
  arrangementHitPieces,
  arrangementHoverPath,
  arrangementMapToCells,
  cellsToArrangementMap,
} from './paint.ts'
export {
  arrangementBuildGeometry,
  arrangementOverlayPath,
  arrangementOverlayPaths,
} from './render.ts'
