/**
 * Fractal-style quadtree subdivision: split cells that are dark or inhomogeneous. Starts from a
 * tiled root grid so depth=3+ never collapses to a single canvas-sized circle.
 */

import { emitMarkShape, markScale } from './marks.ts'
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
  const minCell = Math.max(2, params.cellSize)
  const w = params.outputWidth
  const h = params.outputHeight

  const visit = (x: number, y: number, size: number, depth: number) => {
    if (out.length >= budget) return
    if (x >= w || y >= h || size < 0.5) return
    const x1 = Math.min(w, x + size)
    const y1 = Math.min(h, y + size)
    const a = sampleInkRect(field, params, { x0: x, y0: y, x1, y1 })
    const half = size / 2
    let split = false
    if (depth < params.quadtreeDepth && size > minCell * 1.25) {
      const a00 = sampleInkRect(field, params, { x0: x, y0: y, x1: x + half, y1: y + half })
      const a10 = sampleInkRect(field, params, {
        x0: x + half,
        y0: y,
        x1,
        y1: y + half,
      })
      const a01 = sampleInkRect(field, params, {
        x0: x,
        y0: y + half,
        x1: x + half,
        y1,
      })
      const a11 = sampleInkRect(field, params, {
        x0: x + half,
        y0: y + half,
        x1,
        y1,
      })
      const mean = (a00 + a10 + a01 + a11) / 4
      const var_ =
        ((a00 - mean) ** 2 + (a10 - mean) ** 2 + (a01 - mean) ** 2 + (a11 - mean) ** 2) / 4
      // Split on any noticeable variation, or whenever a dark cell is still coarse.
      split = var_ > 0.004 || (mean > 0.12 && size > minCell * 1.5) || size > minCell * 4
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
    const cell = Math.min(x1 - x, y1 - y)
    const r = (scale * cell) / 2
    const prim = emitMarkShape({
      mark: params.mark,
      cx: x + (x1 - x) / 2,
      cy: y + (y1 - y) / 2,
      r,
      sides: params.sides,
      color,
      cornerRound: params.cornerRound,
    })
    if (prim) out.push(prim)
  }

  // Tile roots so a shallow depth still yields many leaves (never one canvas circle).
  const root = Math.max(minCell * 2, Math.min(w, h) / Math.max(2, params.quadtreeDepth))
  for (let y = 0; y < h && out.length < budget; y += root) {
    for (let x = 0; x < w && out.length < budget; x += root) {
      visit(x, y, root, 0)
    }
  }
  return out
}
