/**
 * Per-cell fill guides for Circles-in-squares.
 *
 * Each cell gets two paint levels on top of the track/square borders:
 *
 * 1. Four corner circles — rounding between the cell border and the inner square (radius clamped to
 *    half the cell)
 * 2. One centred inner square — side from ~0 to the cell size, never outside the cell; its own corner
 *    radius rounds it to a circle or an Apple-like ("wapple") squircle
 */
import { type Circ, type GuideRole, type Primitive, type Seg } from './geometry.ts'

export type CellFillShape = 1 | 2
/** 1 = circular arcs on the inner square, 2 = apple / continuous squircle */

export type { GuideRole }

const seg = (x1: number, y1: number, x2: number, y2: number, role?: GuideRole): Seg => ({
  kind: 'seg',
  x1,
  y1,
  x2,
  y2,
  ...(role ? { role } : {}),
})

const circle = (cx: number, cy: number, r: number, role?: GuideRole): Circ => ({
  kind: 'circle',
  cx,
  cy,
  r,
  ...(role ? { role } : {}),
})

function clampCorner(w: number, h: number, r: number): number {
  return Math.min(Math.max(0, r), Math.min(w, h) / 2)
}

type Pt = [number, number]

function cubic(a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt {
  const u = 1 - t
  const uu = u * u
  const tt = t * t
  const uuu = uu * u
  const ttt = tt * t
  return [
    uuu * a[0] + 3 * uu * t * b[0] + 3 * u * tt * c[0] + ttt * d[0],
    uuu * a[1] + 3 * uu * t * b[1] + 3 * u * tt * c[1] + ttt * d[1],
  ]
}

interface CornerSample {
  ox: number
  oy: number
  inX: number
  inY: number
  outX: number
  outY: number
  r: number
  smooth: number
  samples: number
}

function sampleContinuousCorner(c: CornerSample): Pt[] {
  const s = Math.min(1, Math.max(0, c.smooth))
  const edge = c.r * (1 - s * 0.32)
  const pull = c.r * (0.55 + 0.75 * s)
  const start: Pt = [c.ox - c.inX * edge, c.oy - c.inY * edge]
  const end: Pt = [c.ox + c.outX * edge, c.oy + c.outY * edge]
  const cp1: Pt = [c.ox - c.inX * (edge - pull), c.oy - c.inY * (edge - pull)]
  const cp2: Pt = [c.ox + c.outX * (edge - pull), c.oy + c.outY * (edge - pull)]
  const out: Pt[] = []
  for (let i = 0; i <= c.samples; i++) out.push(cubic(start, cp1, cp2, end, i / c.samples))
  return out
}

interface RoundedRectOpts {
  x: number
  y: number
  w: number
  h: number
  corner: number
  smooth?: number
  samplesPerCorner?: number
}

/** Four circles at the arc centres of a circular rounded rect (tangent to the cell edges). */
export function roundedRectCornerCircles(
  x: number,
  y: number,
  w: number,
  h: number,
  corner: number,
): Circ[] {
  const r = clampCorner(w, h, corner)
  if (r < 0.5) return []
  return [
    circle(x + r, y + r, r, 'corner'),
    circle(x + w - r, y + r, r, 'corner'),
    circle(x + w - r, y + h - r, r, 'corner'),
    circle(x + r, y + h - r, r, 'corner'),
  ]
}

/** Closed polyline: circular quarter-arcs at each corner (clockwise from top). */
export function circularRoundedRectPoints(o: RoundedRectOpts): Pt[] {
  const r = clampCorner(o.w, o.h, o.corner)
  const { x, y, w, h } = o
  if (r < 0.5) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]
  }
  const n = o.samplesPerCorner ?? 10
  const pts: Pt[] = []
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const a = a0 + (a1 - a0) * t
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
    }
  }
  pts.push([x + r, y])
  pts.push([x + w - r, y])
  arc(x + w - r, y + r, -Math.PI / 2, 0)
  pts.push([x + w, y + h - r])
  arc(x + w - r, y + h - r, 0, Math.PI / 2)
  pts.push([x + r, y + h])
  arc(x + r, y + h - r, Math.PI / 2, Math.PI)
  pts.push([x, y + r])
  arc(x + r, y + r, Math.PI, (3 * Math.PI) / 2)
  return pts
}

/** Closed polyline: Apple-like continuous rounded rect (clockwise from top). */
export function continuousRoundedRectPoints(o: RoundedRectOpts): Pt[] {
  const r = clampCorner(o.w, o.h, o.corner)
  const { x, y, w, h } = o
  if (r < 0.5) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]
  }
  const s = Math.min(1, Math.max(0, o.smooth ?? 0.9))
  const samples = o.samplesPerCorner ?? 12
  const edge = r * (1 - s * 0.32)
  const pts: Pt[] = []
  pts.push([x + edge, y])
  pts.push([x + w - edge, y])
  pts.push(
    ...sampleContinuousCorner({
      ox: x + w,
      oy: y,
      inX: 1,
      inY: 0,
      outX: 0,
      outY: 1,
      r,
      smooth: s,
      samples,
    }).slice(1),
  )
  pts.push([x + w, y + h - edge])
  pts.push(
    ...sampleContinuousCorner({
      ox: x + w,
      oy: y + h,
      inX: 0,
      inY: 1,
      outX: -1,
      outY: 0,
      r,
      smooth: s,
      samples,
    }).slice(1),
  )
  pts.push([x + edge, y + h])
  pts.push(
    ...sampleContinuousCorner({
      ox: x,
      oy: y + h,
      inX: -1,
      inY: 0,
      outX: 0,
      outY: -1,
      r,
      smooth: s,
      samples,
    }).slice(1),
  )
  pts.push([x, y + edge])
  pts.push(
    ...sampleContinuousCorner({
      ox: x,
      oy: y,
      inX: 0,
      inY: -1,
      outX: 1,
      outY: 0,
      r,
      smooth: s,
      samples,
    }).slice(1),
  )
  return pts
}

function polylineSegs(pts: Pt[], role: GuideRole): Seg[] {
  if (pts.length < 2) return []
  const out: Seg[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % pts.length]!
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue
    out.push(seg(a[0], a[1], b[0], b[1], role))
  }
  return out
}

/** Tag every primitive with a guide role (used by the multi-tone overlay). */
export function tagRole(prims: readonly Primitive[], role: GuideRole): Primitive[] {
  return prims.map((p) => ({ ...p, role }))
}

export interface CellFillOpts {
  x: number
  y: number
  w: number
  h: number
  shape: CellFillShape
  /** Inner square side as a fraction of min(w,h), 0..1 — stays inside the cell. */
  inner: number
  /** Corner radius of the inner square (board units); max = half the inner side → circle. */
  round: number
  /** Cell corner-circle radius (board units); max = half the cell. */
  corner: number
}

/**
 * Four corner circles (cell rounding) + one centred inner square (optionally rounded). The inner
 * square never extends past the parent cell.
 */
export function cellFillPrimitives(o: CellFillOpts): Primitive[] {
  const cellMin = Math.min(o.w, o.h)
  if (cellMin < 0.5) return []
  const out: Primitive[] = []

  // Inner square: centred, side ∈ (0, cellMin], never outside the cell.
  const side = Math.min(cellMin, Math.max(0, o.inner) * cellMin)
  if (side >= 0.5) {
    const ix = o.x + (o.w - side) / 2
    const iy = o.y + (o.h - side) / 2
    const half = side / 2
    const r = Math.min(Math.max(0, o.round), half)
    const cx = ix + half
    const cy = iy + half
    if (r >= half - 1e-6) {
      // Fully rounded → inscribed circle of the inner square.
      out.push(circle(cx, cy, half, 'center'))
    } else {
      const opts: RoundedRectOpts = {
        x: ix,
        y: iy,
        w: side,
        h: side,
        corner: r,
        samplesPerCorner: o.shape >= 2 ? 12 : 10,
      }
      const pts =
        o.shape >= 2
          ? continuousRoundedRectPoints({ ...opts, smooth: 0.9 })
          : circularRoundedRectPoints(opts)
      out.push(...polylineSegs(pts, 'center'))
    }
  }

  // Cell-level corner circles — radius capped at half the cell.
  const cr = Math.min(Math.max(0, o.corner), cellMin / 2)
  if (cr >= 0.5) out.push(...roundedRectCornerCircles(o.x, o.y, o.w, o.h, cr))
  return out
}
