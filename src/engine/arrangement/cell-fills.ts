/**
 * Per-cell fill guides for Circles-in-squares.
 *
 * Each cell gets two paint levels on top of the track/square borders:
 *
 * 1. Four corner circles — rounding between the cell border and the centre
 * 2. One centre figure — inscribed circle, or a square that rounds (circular arcs / Apple-like
 *    "wapple") up to a full circle
 *
 * That is at least five inner guides per cell (4 corners + 1 centre). Corridor cells (wide×gutter)
 * get the same treatment so every track intersection stays paint-able.
 */
import { type Circ, type GuideRole, type Primitive, type Seg } from './geometry.ts'

export type CellFillShape = 1 | 2
/** 1 = circular corner arcs / centre circle, 2 = apple / continuous squircle centre */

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

/** One closed polyline: Apple-like continuous rounded rect (clockwise from top). */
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

interface CellFillOpts {
  x: number
  y: number
  w: number
  h: number
  shape: CellFillShape
  size: number
}

/**
 * Four corner circles (rounding level) + one centre figure. Corner radius 0 → centre only; at max
 * radius the four corner circles coincide with the inscribed centre circle.
 */
export function cellFillPrimitives(o: CellFillOpts): Primitive[] {
  const half = Math.min(o.w, o.h) / 2
  if (half < 0.5) return []
  const s = Math.min(Math.max(0, o.size), half)
  const cx = o.x + o.w / 2
  const cy = o.y + o.h / 2
  const out: Primitive[] = []

  // Centre figure: inscribed circle, or a (rounded) square for wapple.
  if (o.shape >= 2) {
    if (s >= half - 1e-6) {
      out.push(circle(cx, cy, half, 'center'))
    } else {
      const opts: RoundedRectOpts = {
        x: o.x,
        y: o.y,
        w: o.w,
        h: o.h,
        corner: Math.max(s, 0),
        smooth: 0.9,
        samplesPerCorner: 12,
      }
      out.push(...polylineSegs(continuousRoundedRectPoints(opts), 'center'))
    }
  } else {
    out.push(circle(cx, cy, half, 'center'))
  }

  // Rounding level between cell border and centre — four corner circles.
  if (s >= 0.5) out.push(...roundedRectCornerCircles(o.x, o.y, o.w, o.h, s))
  return out
}
