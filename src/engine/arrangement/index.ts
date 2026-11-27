/**
 * Arrangement (CreateX-style) mode: guides of segments/circles cut the board into faces; painting
 * fills those faces. Geometry is adapted from Gridmark (MIT).
 */
export {
  DEFAULT_BOARD_SIZE,
  MAX_BOARD_SIZE,
  MIN_BOARD_SIZE,
  buildArrangement,
  clampBoardSize,
} from './geometry.ts'
export {
  GRIDS,
  buildGrid,
  defaultsForGrid,
  gridById,
  guideTonesForGrid,
  listExtraGrids,
  listLibraryGrids,
  paramsForGrid,
  type GuideToneChannel,
} from './grids.ts'
export { isBinaryParam, paramsEqual, type GridParamDef, type GridParams } from './grid-params.ts'
export { clearArrangementCache, makeLayer, remeshCells } from './overlay.ts'
export {
  DEFAULT_ARRANGEMENT_GRID,
  arrangementBufferDims,
  arrangementExtent,
  boardSizeOf,
  defaultArrangementSpec,
  parseArrangementSpec,
  type ArrangementSpec,
  type UserArrangementGrid,
} from './spec.ts'
export {
  arrangementGuidePrimitives,
  arrangementHitPieces,
  arrangementMapToCells,
  cellsToArrangementMap,
} from './paint.ts'
export {
  arrangementStampPieceIds,
  arrangementSymmetryHoverPath,
  arrangementSymmetryPieces,
} from './symmetry.util.ts'
export {
  arrangementBuildGeometry,
  arrangementBuildSceneGeometry,
  arrangementOverlayPath,
  arrangementOverlayPaths,
} from './render.ts'
export {
  RECIPE_OP_KINDS,
  RECIPE_OP_SYM_MODES,
  applyRecipeOpXform,
  blankGridRecipe,
  buildOpPrimitives,
  cloneRecipeTemplate,
  defaultRecipeOp,
  isRecipeGridId,
  parseGridRecipePack,
  recipeDefaults,
  recipeOpKindLabel,
  recipeOpLabel,
  recipeTemplates,
  serializeRecipePack,
  type GridRecipe,
  type RecipeOp,
  type RecipeOpKind,
  type RecipeOpSym,
  type RecipeStampOp,
} from './recipe.ts'
export { getRecipe, removeRecipe, upsertRecipe, upsertRecipes } from './recipe-registry.util.ts'
export { STARTER_PACK } from './packs/starter.pack.ts'
