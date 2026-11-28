/**
 * Per-cell fill guides for Circles-in-squares.
 *
 * Each cell gets two paint levels on top of the track/square borders:
 *
 * 1. Four corner circles — rounding between the cell border and the inner square (radius up to half
 *    the cell)
 * 2. One centred inner square — side from ~0 to the cell size; its corner radius goes from sharp to a
 *    full inscribed circle, with circular arcs or CSS-like continuous (squircle) corners
 */
import { type Circ, type GuideRole, type Primitive, type Seg } from './geometry.ts'

export type CellFillShape = 1 | 2
/** 1 = circular arcs on the inner square, 2 = continuous / CSS-like squircle */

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

/**
 * Map a knob to a unit fraction of `half`. Values in (0, 1] are fractions; values &gt; 1 are legacy
 * board-units (pre-fraction sliders) and are divided by `half`.
 */
export function unitFraction(v: number, half: number): number {
  if (!(Number.isFinite(v) && v > 0)) return 0
  if (!(half > 1e-9)) return 0
  if (v > 1) return Math.min(1, v / half)
  return Math.min(1, v)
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

/**
 * CSS-like continuous corner (squircle / Apple continuous). `smooth` 0 ≈ circular, 1 ≈ fuller
 * continuous blend into the edges.
 */
function sampleContinuousCorner(c: CornerSample): Pt[] {
  const s = Math.min(1, Math.max(0, c.smooth))
  // edge inset shrinks as smooth grows so the curve eats more of the side (CSS continuous feel)
  const edge = c.r * (1 - s * 0.42)
  const pull = c.r * (0.52 + 0.95 * s)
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

/**
 * Exact circular rounded rect as 4 edge segs + 4 corner circles (cheap for the arrangement mesher —
 * no polyline arc samples).
 */
export function circularRoundedRectGuides(
  o: { x: number; y: number; w: number; h: number; corner: number },
  role: GuideRole,
): Primitive[] {
  const { x, y, w, h } = o
  const r = clampCorner(w, h, o.corner)
  if (r < 0.5) {
    return polylineSegs(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      role,
    )
  }
  const half = Math.min(w, h) / 2
  if (r >= half - 1e-6) {
    return [circle(x + w / 2, y + h / 2, half, role)]
  }
  return [
    seg(x + r, y, x + w - r, y, role),
    seg(x + w, y + r, x + w, y + h - r, role),
    seg(x + w - r, y + h, x + r, y + h, role),
    seg(x, y + h - r, x, y + r, role),
    circle(x + r, y + r, r, role),
    circle(x + w - r, y + r, r, role),
    circle(x + w - r, y + h - r, r, role),
    circle(x + r, y + h - r, r, role),
  ]
}

/** Closed polyline: CSS-like continuous rounded rect (clockwise from top). */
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
  const s = Math.min(1, Math.max(0, o.smooth ?? 0.85))
  // 5–8 samples: enough for a smooth look without exploding the arrangement mesh
  const samples = o.samplesPerCorner ?? Math.max(5, Math.min(8, 5 + Math.round(s * 3)))
  const edge = r * (1 - s * 0.42)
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
  /**
   * Inner-square corner rounding as a 0..1 fraction of half the inner side (1 → full circle).
   * Legacy board-unit values (&gt; 1) are accepted and normalised.
   */
  round: number
  /**
   * Cell corner-circle radius as a 0..1 fraction of half the cell (1 → cell/2). Legacy board-unit
   * values (&gt; 1) are accepted and normalised.
   */
  corner: number
  /** Continuous-corner intensity when `shape === 2` (0 ≈ circular, 1 ≈ fuller CSS continuous). */
  smooth?: number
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
    const r = unitFraction(o.round, half) * half
    if (r >= half - 1e-6) {
      out.push(circle(ix + half, iy + half, half, 'center'))
    } else if (o.shape >= 2) {
      const smooth = Math.min(1, Math.max(0, o.smooth ?? 0.85))
      const pts = continuousRoundedRectPoints({
        x: ix,
        y: iy,
        w: side,
        h: side,
        corner: r,
        smooth,
      })
      out.push(...polylineSegs(pts, 'center'))
    } else {
      out.push(
        ...circularRoundedRectGuides({ x: ix, y: iy, w: side, h: side, corner: r }, 'center'),
      )
    }
  }

  // Cell-level corner circles — radius up to half the cell (fraction or legacy absolute).
  const cr = unitFraction(o.corner, cellMin / 2) * (cellMin / 2)
  if (cr >= 0.5) out.push(...roundedRectCornerCircles(o.x, o.y, o.w, o.h, cr))
  return out
}
