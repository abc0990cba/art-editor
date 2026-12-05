/** Fractal-style quadtree subdivision: split cells that are dark or inhomogeneous. */

import { markScale } from './marks.ts'
import type { HalftoneParams } from './params.ts'
import type { HalftonePrimitive } from './scene.ts'
import { sampleInkRect, type ToneField } from './tone.ts'

/** Emit one mark per leaf. Depth and minimum cell size come from params / bounds. */
export function buildQuadtreeMarks(
  field: ToneField,
  params: HalftoneParams,
  color: string,
  budget: number,
): HalftonePrimitive[] {
  const out: HalftonePrimitive[] = []
  const minCell = Math.max(1, params.cellSize)
  const visit = (x: number, y: number, size: number, depth: number) => {
    if (out.length >= budget) return
    const a = sampleInkRect(field, params, { x0: x, y0: y, x1: x + size, y1: y + size })
    const half = size / 2
    let split = false
    if (depth < params.quadtreeDepth && size > minCell * 1.5) {
      const a00 = sampleInkRect(field, params, { x0: x, y0: y, x1: x + half, y1: y + half })
      const a10 = sampleInkRect(field, params, {
        x0: x + half,
        y0: y,
        x1: x + size,
        y1: y + half,
      })
      const a01 = sampleInkRect(field, params, {
        x0: x,
        y0: y + half,
        x1: x + half,
        y1: y + size,
      })
      const a11 = sampleInkRect(field, params, {
        x0: x + half,
        y0: y + half,
        x1: x + size,
        y1: y + size,
      })
      const mean = (a00 + a10 + a01 + a11) / 4
      const var_ =
        ((a00 - mean) ** 2 + (a10 - mean) ** 2 + (a01 - mean) ** 2 + (a11 - mean) ** 2) / 4
      split = var_ > 0.01 || (mean > 0.35 && size > minCell * 2)
    }
    if (split) {
      visit(x, y, half, depth + 1)
      visit(x + half, y, half, depth + 1)
      visit(x, y + half, half, depth + 1)
      visit(x + half, y + half, half, depth + 1)
      return
    }
    if (params.toneMode === 'threshold' && a < params.threshold) return
    const scale =
      params.toneMode === 'size' ? markScale(a, params) : params.maxScale * (a > 0.02 ? 1 : 0)
    if (scale <= 1e-4) return
    const r = (scale * size) / 2
    out.push({ kind: 'circle', x: x + size / 2, y: y + size / 2, r, color })
  }

  const side = Math.max(params.outputWidth, params.outputHeight)
  visit(0, 0, side, 0)
  return out
}
