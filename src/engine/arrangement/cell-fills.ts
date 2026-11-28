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
import { continuousCornerSampleCount, sampleCubic, type Pt2 } from './curve-sample.util.ts'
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

type Pt = Pt2

interface CornerSample {
  ox: number
  oy: number
  inX: number
  inY: number
  outX: number
  outY: number
  r: number
  smooth: number
  samples?: number
}

/**
 * CSS-like continuous corner (squircle / Apple continuous). `smooth` 0 ≈ circular, 1 ≈ fuller
 * continuous blend into the edges. Sample count follows chord-error so corners stay visually
 * smooth.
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
  const samples = c.samples ?? continuousCornerSampleCount(c.r, s)
  return sampleCubic(start, cp1, cp2, end, samples)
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

export interface CornerRadii {
  tl: number
  tr: number
  br: number
  bl: number
}

/** Four circles at the arc centres of a circular rounded rect (tangent to the cell edges). */
export function roundedRectCornerCircles(
  x: number,
  y: number,
  w: number,
  h: number,
  corner: number | CornerRadii,
): Circ[] {
  const radii =
    typeof corner === 'number' ? { tl: corner, tr: corner, br: corner, bl: corner } : corner
  const tl = clampCorner(w, h, radii.tl)
  const tr = clampCorner(w, h, radii.tr)
  const br = clampCorner(w, h, radii.br)
  const bl = clampCorner(w, h, radii.bl)
  const out: Circ[] = []
  if (tl >= 0.5) out.push(circle(x + tl, y + tl, tl, 'corner'))
  if (tr >= 0.5) out.push(circle(x + w - tr, y + tr, tr, 'corner'))
  if (br >= 0.5) out.push(circle(x + w - br, y + h - br, br, 'corner'))
  if (bl >= 0.5) out.push(circle(x + bl, y + h - bl, bl, 'corner'))
  return out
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
  const samples = o.samplesPerCorner ?? continuousCornerSampleCount(r, s)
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

/**
 * Open continuous corner curves at the four cell corners (role `corner`). Used when the optional
 * continuous cell-corner mode is on — default cell rounding stays true circles.
 */
export function continuousCellCornerGuides(o: {
  x: number
  y: number
  w: number
  h: number
  corner: number | CornerRadii
  smooth?: number
}): Primitive[] {
  const { x, y, w, h } = o
  const radii =
    typeof o.corner === 'number'
      ? { tl: o.corner, tr: o.corner, br: o.corner, bl: o.corner }
      : o.corner
  const s = Math.min(1, Math.max(0, o.smooth ?? 0.85))
  const corners: CornerSample[] = [
    {
      ox: x + w,
      oy: y,
      inX: 1,
      inY: 0,
      outX: 0,
      outY: 1,
      r: clampCorner(w, h, radii.tr),
      smooth: s,
    },
    {
      ox: x + w,
      oy: y + h,
      inX: 0,
      inY: 1,
      outX: -1,
      outY: 0,
      r: clampCorner(w, h, radii.br),
      smooth: s,
    },
    {
      ox: x,
      oy: y + h,
      inX: -1,
      inY: 0,
      outX: 0,
      outY: -1,
      r: clampCorner(w, h, radii.bl),
      smooth: s,
    },
    {
      ox: x,
      oy: y,
      inX: 0,
      inY: -1,
      outX: 1,
      outY: 0,
      r: clampCorner(w, h, radii.tl),
      smooth: s,
    },
  ]
  const out: Primitive[] = []
  for (const c of corners) {
    if (c.r < 0.5) continue
    c.samples = continuousCornerSampleCount(c.r, s)
    const pts = sampleContinuousCorner(c)
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!
      const b = pts[i + 1]!
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue
      out.push(seg(a[0], a[1], b[0], b[1], 'corner'))
    }
  }
  return out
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
   * values (&gt; 1) are accepted and normalised. Used when per-corner overrides are absent.
   */
  corner: number
  /** Optional per-corner fractions (0..1 of half-cell); fall back to `corner` when omitted. */
  corners?: Partial<CornerRadii>
  /** Continuous-corner intensity when `shape === 2` (0 ≈ circular, 1 ≈ fuller CSS continuous). */
  smooth?: number
  /**
   * Cell-corner mode: 0 = true circles (default, preferred), 1 = CSS-like continuous corner curves.
   * Circular mode is never altered when this stays 0.
   */
  cellCornerStyle?: number
}

/**
 * Four corner circles (cell rounding) + one centred inner square (optionally rounded). The inner
 * square never extends past the parent cell.
 */
export function cellFillPrimitives(o: CellFillOpts): Primitive[] {
  const cellMin = Math.min(o.w, o.h)
  if (cellMin < 0.5) return []
  const out: Primitive[] = []
  const smooth = Math.min(1, Math.max(0, o.smooth ?? 0.85))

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

  // Cell-level corners — default stays true circles; optional continuous curves.
  const halfCell = cellMin / 2
  const baseFrac = unitFraction(o.corner, halfCell)
  const frac = (key: keyof CornerRadii) =>
    o.corners?.[key] === undefined ? baseFrac : unitFraction(o.corners[key]!, halfCell)
  const abs: CornerRadii = {
    tl: frac('tl') * halfCell,
    tr: frac('tr') * halfCell,
    br: frac('br') * halfCell,
    bl: frac('bl') * halfCell,
  }
  if (abs.tl >= 0.5 || abs.tr >= 0.5 || abs.br >= 0.5 || abs.bl >= 0.5) {
    if ((o.cellCornerStyle ?? 0) >= 0.5) {
      out.push(
        ...continuousCellCornerGuides({
          x: o.x,
          y: o.y,
          w: o.w,
          h: o.h,
          corner: abs,
          smooth,
        }),
      )
    } else {
      out.push(...roundedRectCornerCircles(o.x, o.y, o.w, o.h, abs))
    }
  }
  return out
}
