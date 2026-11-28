/**
 * Join exact arrangement outline loops at vertex junctions.
 *
 * Via corner → thin diamond pinch into empty wedges (concave neck after fillet, like pixel
 * iso-0.49). Corner+bridge → deeper web into the same wedges (filled join; neck corners stay
 * concave). Never an exterior circular blob (that reads as convex at the junction).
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

function unitFrom(jx: number, jy: number, p: Pt): Pt {
  const dx = p.x - jx
  const dy = p.y - jy
  const len = Math.hypot(dx, dy) || 1
  return { x: dx / len, y: dy / len }
}

/**
 * Two unit directions from the junction into empty wedges (outside both face loops) — the
 * pixel-grid “empty quadrants” that corner-bridge expands into.
 */
function emptyWedgeDirs(
  jx: number,
  jy: number,
  rays: Pt[],
  loopA: readonly Pt[],
  loopB: readonly Pt[],
): Pt[] {
  const angs = rays.map((p) => Math.atan2(p.y - jy, p.x - jx)).sort((a, b) => a - b)
  if (angs.length < 2) return []
  const dirs: Pt[] = []
  for (let i = 0; i < angs.length; i++) {
    const a0 = angs[i]!
    const a1 = angs[(i + 1) % angs.length]!
    let da = a1 - a0
    if (da <= 0) da += Math.PI * 2
    const amid = a0 + da / 2
    const mx = jx + Math.cos(amid)
    const my = jy + Math.sin(amid)
    if (!pointInPoly(loopA, mx, my) && !pointInPoly(loopB, mx, my)) {
      dirs.push({ x: Math.cos(amid), y: Math.sin(amid) })
    }
  }
  // Need two opposite empty wedges for a pinch; pad from ray bisectors if needed
  while (dirs.length < 2 && angs.length >= 2) {
    const a0 = angs[0]!
    const a1 = angs[1]!
    const amid = a0 + normAngle(a1 - a0) / 2
    dirs.push({ x: Math.cos(amid), y: Math.sin(amid) })
    if (dirs.length < 2) dirs.push({ x: -dirs[0]!.x, y: -dirs[0]!.y })
  }
  return dirs.slice(0, 2)
}

interface JoinOpts {
  loopA: Pt[]
  loopB: Pt[]
  jx: number
  jy: number
  /** Depth of the empty-wedge web (tiny for Via corner pinch, larger for Corner+bridge). */
  depth: number
}

/**
 * Splice two loops at a shared vertex via a diamond into the empty wedges. Reflex corners at the
 * diamond become concave fillets — not an exterior circular blob.
 */
function joinLoopsAtJunction(o: JoinOpts): Pt[] | null {
  const { loopA, loopB, jx, jy, depth } = o
  if (depth <= 0 || loopA.length < 3 || loopB.length < 3) return null
  const ia = nearestIndex(loopA, jx, jy)
  const ib = nearestIndex(loopB, jx, jy)
  const hitR = Math.max(depth * 3, 1)
  if (Math.hypot(loopA[ia]!.x - jx, loopA[ia]!.y - jy) > hitR) return null
  if (Math.hypot(loopB[ib]!.x - jx, loopB[ib]!.y - jy) > hitR) return null

  const nA = loopA.length
  const nB = loopB.length
  const aPrev = loopA[(ia - 1 + nA) % nA]!
  const aNext = loopA[(ia + 1) % nA]!
  const bPrev = loopB[(ib - 1 + nB) % nB]!
  const bNext = loopB[(ib + 1) % nB]!

  const dirs = emptyWedgeDirs(jx, jy, [aPrev, aNext, bPrev, bNext], loopA, loopB)
  if (dirs.length < 2) {
    // fallback: perpendiculars from average edge directions
    const ua = unitFrom(jx, jy, aPrev)
    dirs.push({ x: -ua.y, y: ua.x }, { x: ua.y, y: -ua.x })
  }
  const d1 = dirs[0]!
  const d2 = dirs[1]!
  const p1: Pt = { x: jx + d1.x * depth, y: jy + d1.y * depth }
  const p2: Pt = { x: jx + d2.x * depth, y: jy + d2.y * depth }

  const out: Pt[] = []
  for (let k = 1; k < nA; k++) out.push(loopA[(ia + k) % nA]!)
  out.push(p1)
  for (let k = 1; k < nB; k++) out.push(loopB[(ib + k) % nB]!)
  out.push(p2)
  return simplifyNearCollinear(out)
}

export interface JunctionPoint {
  x: number
  y: number
  scale?: number
}

/** Fuse outline loops at junctions with empty-wedge diamonds (pinch or filled web). */
export function fuseLoopsAtJunctions<T extends JunctionPoint>(
  loops: Pt[][],
  junctions: readonly T[],
  radiusOf: (j: T) => number,
): Pt[][] {
  if (loops.length === 0 || junctions.length === 0) return loops
  const live = loops.map((l) => l.slice())
  for (const j of junctions) {
    const depth = radiusOf(j)
    if (depth <= 0) continue
    const hits: number[] = []
    const hitR = Math.max(depth * 3, 1)
    for (let i = 0; i < live.length; i++) {
      const loop = live[i]
      if (!loop || loop.length < 3) continue
      const idx = nearestIndex(loop, j.x, j.y)
      if (Math.hypot(loop[idx]!.x - j.x, loop[idx]!.y - j.y) <= hitR) hits.push(i)
    }
    if (hits.length < 2) continue
    const ia = hits[0]!
    const ib = hits.find((i) => i !== ia)
    if (ib === undefined) continue
    const a = live[ia]
    const b = live[ib]
    if (!a || !b) continue
    const joined = joinLoopsAtJunction({
      loopA: a,
      loopB: b,
      jx: j.x,
      jy: j.y,
      depth,
    })
    if (!joined || joined.length < 3) continue
    live[ia] = joined
    live[ib] = []
  }
  return live.filter((l) => l.length >= 3)
}

export { simplifyNearCollinear }
