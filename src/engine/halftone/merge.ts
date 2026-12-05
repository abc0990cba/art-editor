/**
 * Metaball merge for liquid presets (halftonemaker.com style): every emitted circle becomes a
 * kernel; dark neighbours fuse into gooey plates while pure light areas stay white holes.
 */

import { buildMetaballField, kernelRadius, traceMetaballLoops } from '../geometry/metaball-field.ts'
import type { HalftoneParams } from './params.ts'
import type { HalftoneCircle, HalftoneContour, HalftonePrimitive } from './scene.ts'

const MAX_MERGE_SOURCES = 12_000

/**
 * Replace circle primitives with merged metaball contours when `params.merge > 0`. Non-circle marks
 * are kept as-is (merge applies to circular kernels only).
 */
export function applyMetaballMerge(
  primitives: readonly HalftonePrimitive[],
  params: HalftoneParams,
): HalftonePrimitive[] {
  if (params.merge <= 0) return [...primitives]
  const circles = primitives.filter((p): p is HalftoneCircle => p.kind === 'circle' && p.r >= 0.3)
  const rest = primitives.filter((p) => p.kind !== 'circle')
  if (circles.length === 0) return [...primitives]

  const w = params.outputWidth
  const h = params.outputHeight
  const cell = Math.max(1, params.cellSize)
  const base = kernelRadius(100, 1)
  const ranked = [...circles].sort((a, b) => b.r - a.r)
  const used = ranked.length > MAX_MERGE_SOURCES ? ranked.slice(0, MAX_MERGE_SOURCES) : ranked

  // Mild cell boost — enough for neighbour glue, not a canvas-wide flood on dense darks.
  const sources = used.map((c) => ({
    x: c.x,
    y: c.y,
    v: 1,
    r: Math.max(0.1, (c.r * (0.7 + params.merge * 0.35) + cell * 0.15 * params.merge) / base),
  }))

  const radii = used.map((c) => c.r).sort((a, b) => a - b)
  const med = radii[Math.floor(radii.length / 2)] ?? 4
  const step = Math.max(0.5, Math.min(3.5, med * 0.18))

  const field = buildMetaballField({
    w,
    h,
    step,
    sources,
    capsules: [],
    take: () => true,
    strength: 100,
    sub: 1,
    falloff: params.falloff,
    squareEdges: false,
  })
  const loops = traceMetaballLoops(field, params.iso, false)
  const color = used[0]!.color
  const scale = field.scale
  const contours: HalftoneContour[] = loops
    .filter((loop) => loop.length >= 3)
    .map((loop) => ({
      kind: 'contour' as const,
      points: loop.map((p) => [p.x * scale, p.y * scale] as [number, number]),
      color,
    }))
  return [...rest, ...contours]
}
