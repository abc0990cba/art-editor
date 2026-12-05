/**
 * Raster → vector halftone converter: adaptive params, tone field, lattices / lines / stipple /
 * quadtree, optional metaball merge, nonzero SVG.
 */

export { deriveHalftoneBounds } from './bounds.ts'
export { canvasSizeFromBitmap, defaultCellSize } from './grid.ts'
export {
  DEFAULT_HALFTONE_PARAMS,
  normalizeHalftoneParams,
  type HalftoneFit,
  type HalftoneGrid,
  type HalftoneMark,
  type HalftoneParams,
  type HalftonePlacement,
} from './params.ts'
export { HALFTONE_DEMO_URLS, HALFTONE_PRESETS, type HalftoneDemoId } from './presets.ts'
export { renderHalftone } from './pipeline.ts'
export type { HalftoneStats } from './scene.ts'
