/**
 * Metaball merge for liquid presets: fuse neighbouring circles into soft meniscus blobs, but keep
 * isolated / tiny dots as compact `<circle>` marks. Avoids multi‑MB SVG blow-ups that blank the
 * preview when every speck becomes a Chaikin-smoothed contour.
 *
 * TODO(halftone-liquid): Liquid / blob still need visual polish vs Halftone Maker — stronger lobed
 * detail inside large dark masses, smoother meniscus without SVG blow-up, and preset retuning so
 * midtones read as fused circular halftone rather than either a flood plate or discrete dots.
 */

import { buildMetaballField, kernelRadius, traceMetaballLoops } from '../geometry/metaball-field.ts'
import type { HalftoneParams } from './params.ts'
import type { HalftoneCircle, HalftoneContour, HalftonePrimitive } from './scene.ts'

const MAX_MERGE_SOURCES = 6_000
const MAX_CAPSULES = 10_000

function collectCircles(primitives: readonly HalftonePrimitive[]): {
  circles: HalftoneCircle[]
  rest: HalftonePrimitive[]
} {
  const circles: HalftoneCircle[] = []
  const rest: HalftonePrimitive[] = []
  for (const p of primitives) {
    if (p.kind === 'circle' && p.r >= 0.25) circles.push(p)
    else rest.push(p)
  }
  return { circles, rest }
}

/** Index neighbours within `reachMul * (ra+rb)` for clustering. */
function neighbourFlags(
  used: readonly HalftoneCircle[],
  cell: number,
  reachMul: number,
): boolean[] {
  const hasN = new Array<boolean>(used.length).fill(false)
  const byRow = new Map<number, number[]>()
  const rowH = Math.max(1, cell * 0.55)
  for (let i = 0; i < used.length; i++) {
    const row = Math.floor(used[i]!.y / rowH)
    const list = byRow.get(row)
    if (list) list.push(i)
    else byRow.set(row, [i])
  }
  for (let i = 0; i < used.length; i++) {
    const a = used[i]!
    const row = Math.floor(a.y / rowH)
    for (let dr = -2; dr <= 2; dr++) {
      const neighbors = byRow.get(row + dr)
      if (!neighbors) continue
      for (const j of neighbors) {
        if (j <= i) continue
        const b = used[j]!
        const dist = Math.hypot(b.x - a.x, b.y - a.y)
        if (dist > 0 && dist <= (a.r + b.r) * reachMul) {
          hasN[i] = true
          hasN[j] = true
        }
      }
    }
  }
  return hasN
}

function buildNeighbourCapsules(
  used: readonly HalftoneCircle[],
  cell: number,
  merge: number,
  base: number,
  reachMul: number,
): { ax: number; ay: number; bx: number; by: number; v: number; r: number }[] {
  const capsules: { ax: number; ay: number; bx: number; by: number; v: number; r: number }[] = []
  const byRow = new Map<number, number[]>()
  const rowH = Math.max(1, cell * 0.55)
  for (let i = 0; i < used.length; i++) {
    const row = Math.floor(used[i]!.y / rowH)
    const list = byRow.get(row)
    if (list) list.push(i)
    else byRow.set(row, [i])
  }
  const minBridge = cell * 0.06
  for (let i = 0; i < used.length && capsules.length < MAX_CAPSULES; i++) {
    const a = used[i]!
    const row = Math.floor(a.y / rowH)
    for (let dr = -2; dr <= 2; dr++) {
      const neighbors = byRow.get(row + dr)
      if (!neighbors) continue
      for (const j of neighbors) {
        if (j <= i) continue
        const b = used[j]!
        const dist = Math.hypot(b.x - a.x, b.y - a.y)
        if (dist > (a.r + b.r) * reachMul || dist < 1e-6) continue
        const minR = Math.min(a.r, b.r)
        if (minR < minBridge) continue
        capsules.push({
          ax: a.x,
          ay: a.y,
          bx: b.x,
          by: b.y,
          v: 1,
          r: Math.max(0.08, (minR * (0.38 + merge * 0.3)) / base),
        })
        if (capsules.length >= MAX_CAPSULES) break
      }
    }
  }
  return capsules
}

/** One Chaikin pass — enough for soft waists without exploding path length. */
function smoothLoop(pts: readonly [number, number][]): [number, number][] {
  if (pts.length < 6) return pts.map((p) => [p[0], p[1]] as [number, number])
  const next: [number, number][] = []
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % n]!
    next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]])
    next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
  }
  return next
}

/** Replace neighbouring circle clusters with metaball contours; leave solo dots as circles. */
export function applyMetaballMerge(
  primitives: readonly HalftonePrimitive[],
  params: HalftoneParams,
): HalftonePrimitive[] {
  if (params.merge <= 0) return [...primitives]
  const { circles, rest } = collectCircles(primitives)
  if (circles.length === 0) return [...primitives]

  const w = params.outputWidth
  const h = params.outputHeight
  const cell = Math.max(1, params.cellSize)
  const base = kernelRadius(100, 1)
  const m = Math.max(0, Math.min(2, params.merge))
  const reachMul = 1.08 + m * 0.5

  const ranked = [...circles].sort((a, b) => b.r - a.r)
  const pool = ranked.length > MAX_MERGE_SOURCES ? ranked.slice(0, MAX_MERGE_SOURCES) : ranked
  const flags = neighbourFlags(pool, cell, reachMul)

  const cluster: HalftoneCircle[] = []
  const solo: HalftoneCircle[] = []
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i]!
    // Tiny isolated dots stay circles; only neighbour clusters (or large overlapping ink) fuse.
    if (flags[i] && c.r >= cell * 0.12) cluster.push(c)
    else solo.push(c)
  }

  if (cluster.length < 2) {
    return [...rest, ...circles]
  }

  const sources = cluster.map((c) => ({
    x: c.x,
    y: c.y,
    v: 1,
    r: Math.max(0.15, (c.r * (1.05 + m * 0.35)) / base),
  }))
  const capsules = buildNeighbourCapsules(cluster, cell, m, base, reachMul)

  const radii = cluster.map((c) => c.r).sort((a, b) => a - b)
  const med = radii[Math.floor(radii.length / 2)] ?? 4
  // Balanced step: smooth enough meniscus, cheap enough for 900px canvases.
  const step = Math.max(0.7, Math.min(3.2, med * 0.22))
  const iso = Math.min(0.7, Math.max(0.32, params.iso))

  const field = buildMetaballField({
    w,
    h,
    step,
    sources,
    capsules,
    take: () => true,
    strength: 100,
    sub: 1,
    falloff: params.falloff,
    squareEdges: false,
  })
  const loops = traceMetaballLoops(field, iso, false)
  const color = cluster[0]!.color
  const scale = field.scale
  const contours: HalftoneContour[] = loops
    .filter((loop) => loop.length >= 3)
    .map((loop) => {
      const raw = loop.map((p) => [p.x * scale, p.y * scale] as [number, number])
      return { kind: 'contour' as const, points: smoothLoop(raw), color }
    })

  // If fusion barely happened, keep original circles (readable + tiny SVG).
  if (contours.length === 0 || contours.length > cluster.length * 0.9) {
    return [...rest, ...circles]
  }

  // Circles beyond the merge pool stay as-is.
  const overflow = ranked.length > pool.length ? ranked.slice(pool.length) : []
  return [...rest, ...solo, ...overflow, ...contours]
}
