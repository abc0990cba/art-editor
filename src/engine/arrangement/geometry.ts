/**
 * Planar arrangement of line segments and circles.
 *
 * A grid is a handful of guide primitives (segments and circles) drawn on a square artboard. The
 * guides cut the artboard into cells. This module finds those cells exactly: it splits every guide
 * where it meets another one, builds a half-edge graph and walks its faces. Arcs stay arcs, so
 * exported artwork is made of true SVG `A` commands rather than polylines.
 *
 * Coordinates are SVG-style: x grows right, y grows down.
 */

/**
 * Reference design size for library/recipe guides. Builders author geometry on this plate; runtime
 * scales to the project's `boardSize` (default 400) so every construction-grid type shares one
 * canvas.
 */
export const BOARD = 240

/** Default project canvas for new arrangement docs (square, board units ≈ CSS px at 1×). */
export const DEFAULT_BOARD_SIZE = 400

export const MIN_BOARD_SIZE = 64
export const MAX_BOARD_SIZE = 2048

/** Overlay tone for construction guides (ignored by the planar engine). */
export type GuideRole = 'track' | 'corner' | 'center'

/** Uniformly scale guide primitives (reference BOARD → project boardSize). */
export function scalePrimitives(primitives: readonly Primitive[], scale: number): Primitive[] {
  if (scale === 1) return primitives.slice()
  return primitives.map((p) => {
    if (p.kind === 'seg') {
      return {
        ...p,
        x1: p.x1 * scale,
        y1: p.y1 * scale,
        x2: p.x2 * scale,
        y2: p.y2 * scale,
      }
    }
    return { ...p, cx: p.cx * scale, cy: p.cy * scale, r: p.r * scale }
  })
}

export function clampBoardSize(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_BOARD_SIZE
  return Math.max(MIN_BOARD_SIZE, Math.min(MAX_BOARD_SIZE, Math.round(n)))
}

export interface Seg {
  kind: 'seg'
  x1: number
  y1: number
  x2: number
  y2: number
  /** Display-only: which overlay tone to stroke with. */
  role?: GuideRole
}

export interface Circ {
  kind: 'circle'
  cx: number
  cy: number
  r: number
  /** Display-only: which overlay tone to stroke with. */
  role?: GuideRole
}

export type Primitive = Seg | Circ

/** A ring is a flat list of points: [x0, y0, x1, y1, ...]. */
export type Ring = number[]

export interface Face {
  id: number
  /** SVG path data for the cell, holes included. */
  d: string
  area: number
  /** [minX, minY, maxX, maxY] */
  bbox: [number, number, number, number]
  /** Flattened outline. rings[0] is the outer boundary, the rest are holes. */
  rings: Ring[]
  /** A point guaranteed to lie inside the cell. */
  point: [number, number]
}

export interface Arrangement {
  size: number
  faces: Face[]
  /** Guides as clipped primitives, ready to draw. */
  guides: Primitive[]
  vertexCount: number
  edgeCount: number
  /**
   * Zero when the cells fit together as a flat sheet should (Euler's formula). Anything else means
   * the engine tied cells in a knot. Used by the tests.
   */
  defect: number
  /** Index of the cell containing the point, or -1. */
  locate(x: number, y: number): number
  /** Outline of the union of the given cells, with shared edges removed. */
  merge(ids: Iterable<number>): string
  /**
   * Polygonal outline loops of the union (arcs flattened). Used by arrangement style modes (outline
   * fillets / extrude) that need point lists rather than SVG path data.
   */
  mergeLoops(ids: Iterable<number>): { x: number; y: number }[][]
  /** Bounding box of the given cells, or null when the set is empty. */
  bounds(ids: Iterable<number>): [number, number, number, number] | null
}

const TOL = 1e-7
// A line or circle counts as touching a circle only when it does so to within
// rounding error. Anything looser treats two real, separate crossings as one
// point, which contradicts where other guides cross nearby.
const TAN = 1e-11
// Points closer than this are one vertex. Guides that are meant to meet at a
// point do so to about a trillionth of a unit, so this leaves a wide margin.
// It must not be much larger: when grids are laid over each other, a guide
// from one can pass a hair away from the point where two others touch, and
// merging those separate crossings ties the surrounding cells in a knot.
const SNAP = 1e-9
const TAU = Math.PI * 2

const fmt = (n: number): string => {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r)
}

/** Liang–Barsky clip of a segment to the artboard. */
function clipSeg(s: Seg, size: number): Seg | null {
  let t0 = 0
  let t1 = 1
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const p = [-dx, dx, -dy, dy]
  const q = [s.x1, size - s.x1, s.y1, size - s.y1]
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-12) {
      if (q[i] < 0) return null
    } else {
      const t = q[i] / p[i]
      if (p[i] < 0) {
        if (t > t1) return null
        if (t > t0) t0 = t
      } else {
        if (t < t0) return null
        if (t < t1) t1 = t
      }
    }
  }
  const out: Seg = {
    kind: 'seg',
    x1: s.x1 + t0 * dx,
    y1: s.y1 + t0 * dy,
    x2: s.x1 + t1 * dx,
    y2: s.y1 + t1 * dy,
  }
  if (Math.hypot(out.x2 - out.x1, out.y2 - out.y1) < 1e-6) return null
  return out
}

function onBorder(s: Seg, size: number): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
  if (near(s.x1, s.x2) && (near(s.x1, 0) || near(s.x1, size))) return true
  if (near(s.y1, s.y2) && (near(s.y1, 0) || near(s.y1, size))) return true
  return false
}

function pointInRing(ring: Ring, x: number, y: number): boolean {
  let inside = false
  const n = ring.length
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = ring[i]
    const yi = ring[i + 1]
    const xj = ring[j]
    const yj = ring[j + 1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

function ringArea(ring: Ring): number {
  let a = 0
  const n = ring.length
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1]
  }
  return a / 2
}

/** Midpoint of the widest horizontal span through the middle of the shape. */
function interiorPoint(rings: Ring[], bbox: Face['bbox']): [number, number] {
  const h = bbox[3] - bbox[1]
  for (const f of [0.5, 0.37, 0.63, 0.21, 0.79]) {
    const y = bbox[1] + h * f + 1.37e-5
    const xs: number[] = []
    for (const ring of rings) {
      const n = ring.length
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const yi = ring[i + 1]
        const yj = ring[j + 1]
        if (yi > y !== yj > y) {
          xs.push(ring[j] + ((y - yj) / (yi - yj)) * (ring[i] - ring[j]))
        }
      }
    }
    xs.sort((a, b) => a - b)
    let best = -1
    let bx = 0
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const w = xs[i + 1] - xs[i]
      if (w > best) {
        best = w
        bx = (xs[i] + xs[i + 1]) / 2
      }
    }
    if (best > 1e-9) return [bx, y]
  }
  return [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2]
}

export function buildArrangement(primitives: Primitive[], size = BOARD): Arrangement {
  // ---- 1. Normalise input -------------------------------------------------
  const segs: Seg[] = [
    { kind: 'seg', x1: 0, y1: 0, x2: size, y2: 0 },
    { kind: 'seg', x1: size, y1: 0, x2: size, y2: size },
    { kind: 'seg', x1: size, y1: size, x2: 0, y2: size },
    { kind: 'seg', x1: 0, y1: size, x2: 0, y2: 0 },
  ]
  const circles: Circ[] = []
  const guides: Primitive[] = []
  const seen = new Set<string>()
  const k4 = (n: number) => Math.round(n * 1e4)

  for (const p of primitives) {
    if (p.kind === 'seg') {
      const c = clipSeg(p, size)
      if (!c || onBorder(c, size)) continue
      const a = `${k4(c.x1)},${k4(c.y1)}`
      const b = `${k4(c.x2)},${k4(c.y2)}`
      const key = a < b ? `s${a}|${b}` : `s${b}|${a}`
      if (seen.has(key)) continue
      seen.add(key)
      segs.push(c)
      guides.push(c)
    } else {
      if (p.r <= 1e-6) continue
      // Skip circles that cannot reach the artboard.
      const nx = Math.max(0, Math.min(size, p.cx))
      const ny = Math.max(0, Math.min(size, p.cy))
      if (Math.hypot(nx - p.cx, ny - p.cy) > p.r + TOL) continue
      const key = `c${k4(p.cx)},${k4(p.cy)},${k4(p.r)}`
      if (seen.has(key)) continue
      seen.add(key)
      circles.push(p)
      guides.push(p)
    }
  }

  // ---- 2. Vertices ----------------------------------------------------------
  const vx: number[] = []
  const vy: number[] = []
  const grid = new Map<string, number>()
  const vertex = (x: number, y: number): number => {
    const gx = Math.round(x / SNAP)
    const gy = Math.round(y / SNAP)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const hit = grid.get(`${gx + dx},${gy + dy}`)
        if (hit !== undefined) return hit
      }
    }
    const id = vx.length
    vx.push(x)
    vy.push(y)
    grid.set(`${gx},${gy}`, id)
    return id
  }
  const inBoard = (x: number, y: number, pad = 1e-6) =>
    x >= -pad && x <= size + pad && y >= -pad && y <= size + pad

  // For each primitive: the points where it must be split.
  const segCuts: { t: number; v: number }[][] = segs.map(() => [])
  const circCuts: { a: number; v: number }[][] = circles.map(() => [])
  const norm = (a: number) => {
    let r = a % TAU
    if (r < 0) r += TAU
    return r
  }

  segs.forEach((s, i) => {
    segCuts[i].push({ t: 0, v: vertex(s.x1, s.y1) }, { t: 1, v: vertex(s.x2, s.y2) })
  })

  // segment x segment
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i]
    const adx = a.x2 - a.x1
    const ady = a.y2 - a.y1
    const alen = Math.hypot(adx, ady)
    for (let j = i + 1; j < segs.length; j++) {
      const b = segs[j]
      const bdx = b.x2 - b.x1
      const bdy = b.y2 - b.y1
      const blen = Math.hypot(bdx, bdy)
      const den = adx * bdy - ady * bdx
      const ex = b.x1 - a.x1
      const ey = b.y1 - a.y1
      if (Math.abs(den) < 1e-10 * alen * blen) {
        // Parallel. If the two lie on the same line and overlap, cut each at
        // the other's endpoints so the shared stretch becomes identical edges,
        // which are then stored once.
        if (Math.abs(ex * ady - ey * adx) / alen > 1e-6) continue
        for (const [px, py] of [
          [b.x1, b.y1],
          [b.x2, b.y2],
        ]) {
          const t = ((px - a.x1) * adx + (py - a.y1) * ady) / (alen * alen)
          if (t > 0 && t < 1) segCuts[i].push({ t, v: vertex(px, py) })
        }
        for (const [px, py] of [
          [a.x1, a.y1],
          [a.x2, a.y2],
        ]) {
          const u = ((px - b.x1) * bdx + (py - b.y1) * bdy) / (blen * blen)
          if (u > 0 && u < 1) segCuts[j].push({ t: u, v: vertex(px, py) })
        }
        continue
      }
      const t = (ex * bdy - ey * bdx) / den
      const u = (ex * ady - ey * adx) / den
      const et = 1e-6 / alen
      const eu = 1e-6 / blen
      if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) continue
      const v = vertex(a.x1 + t * adx, a.y1 + t * ady)
      segCuts[i].push({ t, v })
      segCuts[j].push({ t: u, v })
    }
  }

  // segment x circle
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    const dx = s.x2 - s.x1
    const dy = s.y2 - s.y1
    const len = Math.hypot(dx, dy)
    const et = 1e-6 / len
    for (let j = 0; j < circles.length; j++) {
      const c = circles[j]
      const t0 = ((c.cx - s.x1) * dx + (c.cy - s.y1) * dy) / (len * len)
      const fx = s.x1 + t0 * dx
      const fy = s.y1 + t0 * dy
      const dist = Math.hypot(fx - c.cx, fy - c.cy)
      if (dist > c.r + TAN) continue
      const ts: number[] = []
      if (Math.abs(dist - c.r) <= TAN) {
        ts.push(t0)
      } else {
        const half = Math.sqrt(c.r * c.r - dist * dist) / len
        ts.push(t0 - half, t0 + half)
      }
      for (const t of ts) {
        if (t < -et || t > 1 + et) continue
        const x = s.x1 + t * dx
        const y = s.y1 + t * dy
        const v = vertex(x, y)
        segCuts[i].push({ t, v })
        circCuts[j].push({ a: norm(Math.atan2(vy[v] - c.cy, vx[v] - c.cx)), v })
      }
    }
  }

  // circle x circle
  for (let i = 0; i < circles.length; i++) {
    const a = circles[i]
    for (let j = i + 1; j < circles.length; j++) {
      const b = circles[j]
      const dx = b.cx - a.cx
      const dy = b.cy - a.cy
      const d = Math.hypot(dx, dy)
      if (d < 1e-9) continue
      if (d > a.r + b.r + TAN || d < Math.abs(a.r - b.r) - TAN) continue
      const pts: [number, number][] = []
      const ux = dx / d
      const uy = dy / d
      if (Math.abs(d - (a.r + b.r)) <= TAN) {
        pts.push([a.cx + ux * a.r, a.cy + uy * a.r])
      } else if (Math.abs(d - Math.abs(a.r - b.r)) <= TAN) {
        const sgn = a.r > b.r ? 1 : -1
        pts.push([a.cx + sgn * ux * a.r, a.cy + sgn * uy * a.r])
      } else {
        const m = (d * d + a.r * a.r - b.r * b.r) / (2 * d)
        const h = Math.sqrt(Math.max(0, a.r * a.r - m * m))
        const mx = a.cx + ux * m
        const my = a.cy + uy * m
        pts.push([mx - uy * h, my + ux * h], [mx + uy * h, my - ux * h])
      }
      for (const [x, y] of pts) {
        if (!inBoard(x, y)) continue
        const v = vertex(x, y)
        circCuts[i].push({ a: norm(Math.atan2(vy[v] - a.cy, vx[v] - a.cx)), v })
        circCuts[j].push({ a: norm(Math.atan2(vy[v] - b.cy, vx[v] - b.cx)), v })
      }
    }
  }

  // Quarter points keep every arc at 90° or less, so the SVG large-arc flag
  // is always 0 and a lone circle still has vertices to hang edges on.
  circles.forEach((c, i) => {
    for (let q = 0; q < 4; q++) {
      const ang = (q * Math.PI) / 2
      const x = c.cx + c.r * Math.cos(ang)
      const y = c.cy + c.r * Math.sin(ang)
      if (!inBoard(x, y)) continue
      const v = vertex(x, y)
      circCuts[i].push({ a: norm(Math.atan2(vy[v] - c.cy, vx[v] - c.cx)), v })
    }
  })

  // ---- 3. Edges -------------------------------------------------------------
  // Edge e owns half-edges 2e (a -> b) and 2e + 1 (b -> a).
  const eA: number[] = []
  const eB: number[] = []
  const eCirc: number[] = [] // circle index, or -1 for a straight edge
  const eFrom: number[] = [] // start angle (arcs)
  const eSpan: number[] = [] // angular span (arcs), always > 0
  const eDir: number[] = [] // direction a -> b of the guide it lies on (straight edges)
  const edgeKeys = new Set<string>()

  segCuts.forEach((cuts, si) => {
    const s = segs[si]
    const dir = Math.atan2(s.y2 - s.y1, s.x2 - s.x1)
    cuts.sort((p, q) => p.t - q.t)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i].v
      const b = cuts[i + 1].v
      if (a === b) continue
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      if (edgeKeys.has(key)) continue
      edgeKeys.add(key)
      eA.push(a)
      eB.push(b)
      eCirc.push(-1)
      eFrom.push(0)
      eSpan.push(0)
      eDir.push(dir)
    }
  })

  circCuts.forEach((cuts, ci) => {
    const c = circles[ci]
    cuts.sort((p, q) => p.a - q.a)
    // Drop repeats of the same vertex (several guides meeting at one point).
    const uniq = cuts.filter((p, i) => i === 0 || p.v !== cuts[i - 1].v)
    if (uniq.length > 1 && uniq[0].v === uniq[uniq.length - 1].v) uniq.pop()
    if (uniq.length < 2) return
    for (let i = 0; i < uniq.length; i++) {
      const p = uniq[i]
      const q = uniq[(i + 1) % uniq.length]
      let span = q.a - p.a
      if (span <= 0) span += TAU
      const mid = p.a + span / 2
      if (!inBoard(c.cx + c.r * Math.cos(mid), c.cy + c.r * Math.sin(mid), 1e-9)) continue
      eA.push(p.v)
      eB.push(q.v)
      eCirc.push(ci)
      eFrom.push(p.a)
      eSpan.push(span)
      eDir.push(0)
    }
  })

  const E = eA.length
  const H = E * 2
  const V = vx.length
  const orig = (h: number) => (h & 1 ? eB[h >> 1] : eA[h >> 1])
  const dest = (h: number) => (h & 1 ? eA[h >> 1] : eB[h >> 1])

  // ---- 4. Sort half-edges around each vertex ----------------------------------
  // Direction is measured to a point a short way along the edge. For an arc
  // that nudges the angle towards the side it bends to, which orders an arc
  // and a line correctly even when they are tangent at the vertex.
  const hAngle = new Float64Array(H)
  for (let h = 0; h < H; h++) {
    const e = h >> 1
    const ci = eCirc[e]
    if (ci < 0) {
      // Use the guide's own direction. The end points have been snapped, so
      // on a very short edge the direction between them is not reliable.
      const a = h & 1 ? eDir[e] + Math.PI : eDir[e]
      hAngle[h] = Math.atan2(Math.sin(a), Math.cos(a))
    } else {
      const c = circles[ci]
      const step = Math.min(1e-3 / c.r, eSpan[e] / 2)
      const from = h & 1 ? eFrom[e] + eSpan[e] : eFrom[e]
      const to = h & 1 ? from - step : from + step
      hAngle[h] = Math.atan2(
        c.r * (Math.sin(to) - Math.sin(from)),
        c.r * (Math.cos(to) - Math.cos(from)),
      )
    }
  }
  const out: number[][] = Array.from({ length: V }, () => [])
  for (let h = 0; h < H; h++) out[orig(h)].push(h)
  const slot = new Int32Array(H)
  for (const list of out) {
    list.sort((p, q) => hAngle[p] - hAngle[q])
    list.forEach((h, i) => (slot[h] = i))
  }
  const next = new Int32Array(H)
  for (let h = 0; h < H; h++) {
    const t = h ^ 1
    const list = out[orig(t)]
    next[h] = list[(slot[t] - 1 + list.length) % list.length]
  }

  // ---- 5. Walk the cycles -----------------------------------------------------
  const flatten = (h: number, into: Ring) => {
    const e = h >> 1
    const o = orig(h)
    into.push(vx[o], vy[o])
    const ci = eCirc[e]
    if (ci < 0) return
    const c = circles[ci]
    // Chord ≤ ~0.003 board units so style-mode flatten (outline/extrude) never looks faceted
    const maxStep = 2 * Math.acos(Math.max(0, 1 - 0.003 / Math.max(c.r, 1e-3)))
    const n = Math.max(4, Math.ceil(eSpan[e] / maxStep))
    for (let k = 1; k < n; k++) {
      const f = k / n
      const ang = h & 1 ? eFrom[e] + eSpan[e] * (1 - f) : eFrom[e] + eSpan[e] * f
      into.push(c.cx + c.r * Math.cos(ang), c.cy + c.r * Math.sin(ang))
    }
  }

  const pathOf = (cycle: number[]): string => {
    const o = orig(cycle[0])
    let d = `M${fmt(vx[o])} ${fmt(vy[o])}`
    for (const h of cycle) {
      const e = h >> 1
      const to = dest(h)
      if (eCirc[e] < 0) {
        d += `L${fmt(vx[to])} ${fmt(vy[to])}`
      } else {
        const r = fmt(circles[eCirc[e]].r)
        d += `A${r} ${r} 0 0 ${h & 1 ? 0 : 1} ${fmt(vx[to])} ${fmt(vy[to])}`
      }
    }
    return d + 'Z'
  }

  /**
   * Path for an outline, with straight runs joined into single lines and runs along one circle
   * joined into single arcs. Outlines of merged cells would otherwise carry a point at every guide
   * they cross.
   */
  const outlineOf = (loop: number[]): string => {
    const n = loop.length
    const continues = (p: number, q: number) => {
      const cp = eCirc[p >> 1]
      const cq = eCirc[q >> 1]
      if (cp !== cq) return false
      if (cp >= 0) return (p & 1) === (q & 1)
      const turn = Math.abs(hAngle[p] - hAngle[q])
      return turn < 1e-9 || Math.abs(turn - TAU) < 1e-9
    }
    let start = -1
    for (let i = 0; i < n; i++) {
      if (!continues(loop[(i + n - 1) % n], loop[i])) {
        start = i
        break
      }
    }
    const whole = start < 0
    if (whole) {
      // Every edge continues the one before: the outline is a single circle.
      if (eCirc[loop[0] >> 1] < 0) return pathOf(loop)
      start = 0
    }
    const o = orig(loop[start])
    let d = `M${fmt(vx[o])} ${fmt(vy[o])}`
    for (let i = 0; i < n;) {
      const first = loop[(start + i) % n]
      let last = first
      let span = eSpan[first >> 1]
      let j = i + 1
      while (j < n && (whole || continues(last, loop[(start + j) % n]))) {
        last = loop[(start + j) % n]
        span += eSpan[last >> 1]
        j++
      }
      const to = dest(last)
      if (eCirc[first >> 1] < 0) {
        d += `L${fmt(vx[to])} ${fmt(vy[to])}`
      } else {
        // Write long arcs as several short ones. An arc near a half turn is
        // pinned down so loosely by its end points that rounding them to
        // three decimals can move it by a quarter of a unit.
        const c = circles[eCirc[first >> 1]]
        const r = fmt(c.r)
        const back = first & 1
        const from = back ? eFrom[first >> 1] + eSpan[first >> 1] : eFrom[first >> 1]
        const parts = Math.max(1, Math.ceil(span / (TAU / 3) - 1e-9))
        for (let k = 1; k <= parts; k++) {
          const ang = from + (back ? -1 : 1) * ((span * k) / parts)
          const x = k === parts ? vx[to] : c.cx + c.r * Math.cos(ang)
          const y = k === parts ? vy[to] : c.cy + c.r * Math.sin(ang)
          d += `A${r} ${r} 0 0 ${back ? 0 : 1} ${fmt(x)} ${fmt(y)}`
        }
      }
      i = j
    }
    return d + 'Z'
  }

  interface Cycle {
    hes: number[]
    ring: Ring
    signed: number
  }
  const cycles: Cycle[] = []
  const done = new Uint8Array(H)
  for (let h0 = 0; h0 < H; h0++) {
    if (done[h0]) continue
    const hes: number[] = []
    const ring: Ring = []
    let h = h0
    do {
      done[h] = 1
      hes.push(h)
      flatten(h, ring)
      h = next[h]
    } while (h !== h0)
    cycles.push({ hes, ring, signed: ringArea(ring) })
  }

  // The artboard outline is the largest cycle. Cycles wound the same way are
  // outer boundaries of free-floating guide islands (holes in some cell);
  // cycles wound the other way are the cells.
  let outer = 0
  cycles.forEach((c, i) => {
    if (Math.abs(c.signed) > Math.abs(cycles[outer].signed)) outer = i
  })
  const outerSign = Math.sign(cycles[outer].signed)

  const parent = Int32Array.from({ length: V }, (_, i) => i)
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]]
      a = parent[a]
    }
    return a
  }
  for (let e = 0; e < E; e++) parent[find(eA[e])] = find(eB[e])

  const faceOf = new Int32Array(H).fill(-1)
  const faceCycles: number[][][] = []
  const faces: Face[] = []
  const faceComp: number[] = []

  cycles.forEach((c) => {
    if (Math.sign(c.signed) === outerSign) return
    const id = faces.length
    for (const h of c.hes) faceOf[h] = id
    faceCycles.push([c.hes])
    faceComp.push(find(orig(c.hes[0])))
    faces.push({
      id,
      d: '',
      area: Math.abs(c.signed),
      bbox: [0, 0, 0, 0],
      rings: [c.ring],
      point: [0, 0],
    })
  })

  cycles.forEach((c, i) => {
    if (i === outer || Math.sign(c.signed) !== outerSign) return
    const comp = find(orig(c.hes[0]))
    const px = c.ring[0]
    const py = c.ring[1]
    let host = -1
    for (const f of faces) {
      if (faceComp[f.id] === comp) continue
      if (host >= 0 && f.area >= faces[host].area) continue
      if (pointInRing(f.rings[0], px, py)) host = f.id
    }
    if (host < 0) return
    for (const h of c.hes) faceOf[h] = host
    faceCycles[host].push(c.hes)
    faces[host].rings.push(c.ring)
  })

  for (const f of faces) {
    const outerRing = f.rings[0]
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < outerRing.length; i += 2) {
      minX = Math.min(minX, outerRing[i])
      maxX = Math.max(maxX, outerRing[i])
      minY = Math.min(minY, outerRing[i + 1])
      maxY = Math.max(maxY, outerRing[i + 1])
    }
    f.bbox = [minX, minY, maxX, maxY]
    for (let i = 1; i < f.rings.length; i++) f.area -= Math.abs(ringArea(f.rings[i]))
    f.d = faceCycles[f.id].map(pathOf).join('')
    f.point = interiorPoint(f.rings, f.bbox)
  }

  // ---- 6. Queries -------------------------------------------------------------
  // Bucket the cells by bounding box so a lookup only tests nearby ones.
  const N = 24
  const buckets: number[][] = Array.from({ length: N * N }, () => [])
  const slot1 = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v / size) * N)))
  for (const f of faces) {
    for (let by = slot1(f.bbox[1]); by <= slot1(f.bbox[3]); by++) {
      for (let bx = slot1(f.bbox[0]); bx <= slot1(f.bbox[2]); bx++) buckets[by * N + bx].push(f.id)
    }
  }

  const locate = (x: number, y: number): number => {
    if (!(x >= 0 && x <= size && y >= 0 && y <= size)) return -1
    for (const id of buckets[slot1(y) * N + slot1(x)]) {
      const f = faces[id]
      const b = f.bbox
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue
      if (!pointInRing(f.rings[0], x, y)) continue
      let inHole = false
      for (let i = 1; i < f.rings.length; i++) {
        if (pointInRing(f.rings[i], x, y)) inHole = true
      }
      if (!inHole) return f.id
    }
    return -1
  }

  const collectRimLoops = (ids: Iterable<number>): number[][] => {
    const inSet = new Uint8Array(faces.length)
    const list: number[] = []
    for (const id of ids) {
      if (id >= 0 && id < faces.length && !inSet[id]) {
        inSet[id] = 1
        list.push(id)
      }
    }
    // A half-edge is on the outline when its own cell is filled and the cell
    // across the edge is not.
    const isRim = (h: number) => {
      const f = faceOf[h]
      if (f < 0 || !inSet[f]) return false
      const g = faceOf[h ^ 1]
      return g < 0 || !inSet[g]
    }
    const used = new Set<number>()
    const loops: number[][] = []
    for (const id of list) {
      for (const cyc of faceCycles[id]) {
        for (const start of cyc) {
          if (used.has(start) || !isRim(start)) continue
          const loop: number[] = []
          let h = start
          let guard = 0
          do {
            used.add(h)
            loop.push(h)
            // Pivot around the end vertex until the outline continues.
            let n = next[h]
            while (!isRim(n) && guard++ < H * 4) n = next[n ^ 1]
            h = n
          } while (h !== start && guard++ < H * 4)
          if (loop.length >= 3) loops.push(loop)
        }
      }
    }
    return loops
  }

  const merge = (ids: Iterable<number>): string => {
    let d = ''
    for (const loop of collectRimLoops(ids)) d += outlineOf(loop)
    return d
  }

  const mergeLoops = (ids: Iterable<number>): { x: number; y: number }[][] => {
    const rings: { x: number; y: number }[][] = []
    for (const loop of collectRimLoops(ids)) {
      const ring: Ring = []
      for (const h of loop) flatten(h, ring)
      const pts: { x: number; y: number }[] = []
      for (let i = 0; i + 1 < ring.length; i += 2) pts.push({ x: ring[i]!, y: ring[i + 1]! })
      if (pts.length >= 3) rings.push(pts)
    }
    return rings
  }

  const bounds = (ids: Iterable<number>): [number, number, number, number] | null => {
    let b: [number, number, number, number] | null = null
    for (const id of ids) {
      const f = faces[id]
      if (!f) continue
      b = b
        ? [
            Math.min(b[0], f.bbox[0]),
            Math.min(b[1], f.bbox[1]),
            Math.max(b[2], f.bbox[2]),
            Math.max(b[3], f.bbox[3]),
          ]
        : [...f.bbox]
    }
    return b
  }

  // V - E + F = 2 for every connected piece of a flat drawing, where F counts
  // every loop the walk found, slivers and outsides included.
  const roots = new Set<number>()
  let used = 0
  for (let v = 0; v < V; v++) {
    if (out[v].length === 0) continue
    used++
    roots.add(find(v))
  }
  const defect = used - E + cycles.length - 2 * roots.size

  return {
    size,
    faces,
    guides,
    vertexCount: V,
    edgeCount: E,
    defect,
    locate,
    merge,
    mergeLoops,
    bounds,
  }
}
