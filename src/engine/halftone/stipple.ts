/** Weighted blue-noise / best-candidate stippling with light repulsion (no Voronoi dependency). */

import type { HalftoneParams } from './params.ts'
import type { HalftonePrimitive } from './scene.ts'
import { sampleInkAt, type ToneField } from './tone.ts'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Pt {
  x: number
  y: number
}

/** Place up to `stippleCount` points with probability ∝ ink, then a few repulsion passes. */
export function buildStippleMarks(
  field: ToneField,
  params: HalftoneParams,
  color: string,
  budget: number,
): HalftonePrimitive[] {
  const target = Math.min(budget, params.stippleCount)
  const rand = mulberry32(params.seed | 0)
  const w = params.outputWidth
  const h = params.outputHeight
  const pts: Pt[] = []
  const tries = target * 8
  for (let i = 0; i < tries && pts.length < target; i++) {
    const x = rand() * w
    const y = rand() * h
    const ink = sampleInkAt(field, params, x, y)
    if (rand() > ink) continue
    pts.push({ x, y })
  }

  const minDist = Math.max(1, params.cellSize * 0.35)
  const minDist2 = minDist * minDist
  for (let iter = 0; iter < 4; iter++) {
    for (let i = 0; i < pts.length; i++) {
      let fx = 0
      let fy = 0
      const a = pts[i]!
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue
        const b = pts[j]!
        const dx = a.x - b.x
        const dy = a.y - b.y
        const d2 = dx * dx + dy * dy
        if (d2 < minDist2 && d2 > 1e-6) {
          const inv = (minDist2 - d2) / d2
          fx += dx * inv
          fy += dy * inv
        }
      }
      a.x = Math.min(w, Math.max(0, a.x + fx * 0.08))
      a.y = Math.min(h, Math.max(0, a.y + fy * 0.08))
    }
  }

  const r = Math.max(0.4, (params.maxScale * params.cellSize) / 4)
  return pts.map((p) => ({ kind: 'circle' as const, x: p.x, y: p.y, r, color }))
}
