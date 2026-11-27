export { parseModularSpec } from './parse-spec.ts'
export { resampleModularCells, resampleModularCellObj } from './resample.ts'
export { makeModularGrid, modularBufferDims, type ModularGrid } from './slots.ts'
export {
  clampModularSpec,
  DEFAULT_TRACK_PATTERN,
  defaultModularSquareSpec,
  type ModularSquareSpec,
} from './tracks.ts'
export { modularBuildGeometry } from './union.ts'
export { framePath, moduleGuidePath, modulePath, trackGuidePath } from './modules.ts'

import { makeModularGrid } from './slots.ts'
import type { ModularSquareSpec } from './tracks.ts'

/** World extent for a modular square spec. */
export function modularExtent(spec: ModularSquareSpec): { w: number; h: number } {
  const g = makeModularGrid(spec)
  return { w: g.w, h: g.h }
}
