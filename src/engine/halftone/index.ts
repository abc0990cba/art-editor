/**
 * Raster → vector halftone converter: adaptive params, tone field, lattices / lines / stipple /
 * quadtree, optional metaball merge, layer masks, nonzero SVG.
 */

export { deriveHalftoneBounds } from './bounds.ts'
export { canvasSizeFromBitmap, defaultCellSize } from './grid.ts'
export {
  createHalftoneLayer,
  defaultHalftoneLayers,
  ensureLayerMask,
  layerToTransferable,
  normalizeHalftoneLayers,
  type HalftoneLayer,
} from './layers.ts'
export {
  cloneMask,
  createEmptyMask,
  createFullMask,
  fillMaskEllipse,
  fillMaskPolygon,
  fillMaskRect,
  invertMask,
  subtractMask,
  type HalftoneMask,
  type MaskDrawMode,
} from './mask.ts'
export {
  composeHalftonePreset,
  DEFAULT_HALFTONE_PARAMS,
  normalizeHalftoneParams,
  resetHalftoneParams,
  type HalftoneFit,
  type HalftoneGrid,
  type HalftoneMark,
  type HalftoneMarkAlt,
  type HalftoneMarkAltPattern,
  type HalftoneParams,
  type HalftonePlacement,
} from './params.ts'
export { HALFTONE_DEMO_URLS, HALFTONE_PRESETS, type HalftoneDemoId } from './presets.ts'
export { renderHalftone, renderHalftoneLayers } from './pipeline.ts'
export type { HalftoneStats } from './scene.ts'
