/**
 * Join exact arrangement outline loops at vertex junctions with circular bridges, then the caller
 * applies constant-R fillets (pixel-grid steel-shape spirit without raster melt).
 */
import type { Pt } from '../geometry/marching-squares.ts'

function pointInPoly(loop: readonly Pt[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const xi = loop[i]!.x
    const yi = loop[i]!.y
    const xj = loop[j]!.x
    const yj = loop[j]!.y
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi) inside = !inside
  }
  return inside
}

function nearestIndex(loop: readonly Pt[], x: number, y: number): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < loop.length; i++) {
    const d = Math.hypot(loop[i]!.x - x, loop[i]!.y - y)
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

function normAngle(a: number): number {
  let x = a
  while (x <= -Math.PI) x += Math.PI * 2
  while (x > Math.PI) x -= Math.PI * 2
  return x
}

function simplifyNearCollinear(raw: Pt[], eps = 1e-4): Pt[] {
  if (raw.length < 3) return raw.slice()
  const out: Pt[] = []
  const n = raw.length
  for (let i = 0; i < n; i++) {
    const a = raw[(i - 1 + n) % n]!
    const b = raw[i]!
    const c = raw[(i + 1) % n]!
    const d1x = b.x - a.x
    const d1y = b.y - a.y
    const d2x = c.x - b.x
    const d2y = c.y - b.y
    const cross = d1x * d2y - d1y * d2x
    const scale = Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)
    if (scale > 1e-12 && Math.abs(cross) > eps * scale) out.push(b)
  }
  return out.length >= 3 ? out : raw.slice()
}

interface ArcOpts {
  cx: number
  cy: number
  r: number
  a0: number
  a1: number
  loopA: readonly Pt[]
  loopB: readonly Pt[]
}

/** Sample an arc; prefer the side whose midpoint lies outside both loops. */
function bridgeArc(o: ArcOpts): Pt[] {
  const { cx, cy, r, a0, a1, loopA, loopB } = o
  const candidates: { da: number; steps: number }[] = []
  let dccw = normAngle(a1 - a0)
  if (dccw < 0) dccw += Math.PI * 2
  const dcw = dccw - Math.PI * 2
  for (const da of [dccw, dcw]) {
    if (Math.abs(da) < 1e-6) continue
    const amid = a0 + da / 2
    const mx = cx + r * Math.cos(amid)
    const my = cy + r * Math.sin(amid)
    const outside = !pointInPoly(loopA, mx, my) && !pointInPoly(loopB, mx, my)
    const steps = Math.max(4, Math.ceil((Math.abs(da) / Math.PI) * 10))
    candidates.push({ da, steps })
    if (outside) {
      const out: Pt[] = []
      for (let i = 1; i < steps; i++) {
        const a = a0 + (da * i) / steps
        out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) })
      }
      return out
    }
  }
  const { da, steps } = candidates.sort((u, v) => Math.abs(u.da) - Math.abs(v.da))[0] ?? {
    da: dccw,
    steps: 6,
  }
  const out: Pt[] = []
  for (let i = 1; i < steps; i++) {
    const a = a0 + (da * i) / steps
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) })
  }
  return out
}

interface JoinOpts {
  loopA: Pt[]
  loopB: Pt[]
  jx: number
  jy: number
  r: number
}

/** Splice two closed loops at a shared vertex via a circular bridge of radius r. */
function joinLoopsAtJunction(o: JoinOpts): Pt[] | null {
  const { loopA, loopB, jx, jy, r } = o
  if (r <= 0 || loopA.length < 3 || loopB.length < 3) return null
  const ia = nearestIndex(loopA, jx, jy)
  const ib = nearestIndex(loopB, jx, jy)
  if (Math.hypot(loopA[ia]!.x - jx, loopA[ia]!.y - jy) > r * 3) return null
  if (Math.hypot(loopB[ib]!.x - jx, loopB[ib]!.y - jy) > r * 3) return null

  const nA = loopA.length
  const nB = loopB.length
  const aPrev = loopA[(ia - 1 + nA) % nA]!
  const aNext = loopA[(ia + 1) % nA]!
  const bPrev = loopB[(ib - 1 + nB) % nB]!
  const bNext = loopB[(ib + 1) % nB]!

  const out: Pt[] = []
  for (let k = 1; k < nA; k++) out.push(loopA[(ia + k) % nA]!)
  out.push(
    ...bridgeArc({
      cx: jx,
      cy: jy,
      r,
      a0: Math.atan2(aPrev.y - jy, aPrev.x - jx),
      a1: Math.atan2(bNext.y - jy, bNext.x - jx),
      loopA,
      loopB,
    }),
  )
  for (let k = 1; k < nB; k++) out.push(loopB[(ib + k) % nB]!)
  out.push(
    ...bridgeArc({
      cx: jx,
      cy: jy,
      r,
      a0: Math.atan2(bPrev.y - jy, bPrev.x - jx),
      a1: Math.atan2(aNext.y - jy, aNext.x - jx),
      loopA,
      loopB,
    }),
  )
  return simplifyNearCollinear(out)
}

export interface JunctionPoint {
  x: number
  y: number
  scale?: number
}

/** Fuse outline loops that meet at junctions by splicing circular bridges into single loops. */
export function fuseLoopsAtJunctions<T extends JunctionPoint>(
  loops: Pt[][],
  junctions: readonly T[],
  radiusOf: (j: T) => number,
): Pt[][] {
  if (loops.length === 0 || junctions.length === 0) return loops
  const live = loops.map((l) => l.slice())
  for (const j of junctions) {
    const r = radiusOf(j)
    if (r <= 0) continue
    const hits: number[] = []
    for (let i = 0; i < live.length; i++) {
      const loop = live[i]
      if (!loop || loop.length < 3) continue
      const idx = nearestIndex(loop, j.x, j.y)
      if (Math.hypot(loop[idx]!.x - j.x, loop[idx]!.y - j.y) <= r * 3) hits.push(i)
    }
    if (hits.length < 2) continue
    const ia = hits[0]!
    const ib = hits.find((i) => i !== ia)
    if (ib === undefined) continue
    const a = live[ia]
    const b = live[ib]
    if (!a || !b) continue
    const joined = joinLoopsAtJunction({ loopA: a, loopB: b, jx: j.x, jy: j.y, r })
    if (!joined || joined.length < 3) continue
    live[ia] = joined
    live[ib] = []
  }
  return live.filter((l) => l.length >= 3)
}

export { simplifyNearCollinear }
