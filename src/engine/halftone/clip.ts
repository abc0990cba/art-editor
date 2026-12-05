/**
 * Clip halftone primitives by a raster mask. Marks whose centre coverage is below threshold are
 * dropped; optional soft scale shrinks circles by local coverage.
 */

import type { HalftoneMask } from './mask.ts'
import { sampleMask } from './mask.ts'
import type { HalftonePrimitive } from './scene.ts'

function centroid(points: readonly [number, number][]): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 }
  let x = 0
  let y = 0
  for (const p of points) {
    x += p[0]
    y += p[1]
  }
  return { x: x / points.length, y: y / points.length }
}

function primitiveCenter(p: HalftonePrimitive): { x: number; y: number } {
  if (p.kind === 'circle') return { x: p.x, y: p.y }
  return centroid(p.points)
}

/**
 * Filter (and optionally soft-scale) marks by mask coverage at their centre. `threshold` is 0..1;
 * below → drop. When `soft` is true, circle radii scale by coverage.
 */
export function clipPrimitivesByMask(
  primitives: readonly HalftonePrimitive[],
  mask: HalftoneMask | null,
  opts: { threshold?: number; soft?: boolean } = {},
): HalftonePrimitive[] {
  if (!mask) return [...primitives]
  const threshold = Math.max(0, Math.min(1, opts.threshold ?? 0.5))
  const soft = opts.soft === true
  const out: HalftonePrimitive[] = []
  for (const p of primitives) {
    const c = primitiveCenter(p)
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue
    const cov = sampleMask(mask, c.x, c.y)
    if (cov < threshold) continue
    if (soft && p.kind === 'circle') {
      const r = p.r * cov
      if (r < 0.25) continue
      out.push({ ...p, r })
      continue
    }
    out.push(p)
  }
  return out
}
