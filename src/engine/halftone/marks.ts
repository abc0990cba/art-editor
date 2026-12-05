/** Compact mark synthesis: √area size mapping + density/threshold screens. */

import { blueNoise16 } from '../dither/blue-noise.ts'
import { BAYER8, thresholdAt } from '../dither/matrices.ts'
import { hash2 } from '../texture/core.ts'
import type { LatticePoint } from './grid.ts'
import type {
  HalftoneMark,
  HalftoneMarkAltPattern,
  HalftoneParams,
  HalftoneScreen,
} from './params.ts'
import type { HalftonePrimitive } from './scene.ts'
import { sampleInkRect, type ToneField } from './tone.ts'

const BLUE16 = blueNoise16()

function screenThreshold(screen: HalftoneScreen, col: number, row: number, seed: number): number {
  if (screen === 'bayer') return thresholdAt(BAYER8, 8, 64, col, row)
  if (screen === 'blue') return thresholdAt(BLUE16, 16, 256, col, row)
  return (hash2(col, row, seed) >>> 0) / 4294967296
}

/** Linear size for ink `a` under √area law, in canvas units (full diameter for compact marks). */
export function markScale(a: number, params: HalftoneParams): number {
  const t = Math.min(1, Math.max(0, a))
  const s = params.minScale + (params.maxScale - params.minScale) * Math.sqrt(t)
  return s
}

function regularPolygon(
  cx: number,
  cy: number,
  r: number,
  n: number,
  rot = -Math.PI / 2,
): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return pts
}

function diamondPts(cx: number, cy: number, rx: number, ry = rx): [number, number][] {
  return [
    [cx, cy - ry],
    [cx + rx, cy],
    [cx, cy + ry],
    [cx - rx, cy],
  ]
}

function squarePts(cx: number, cy: number, r: number): [number, number][] {
  return [
    [cx - r, cy - r],
    [cx + r, cy - r],
    [cx + r, cy + r],
    [cx - r, cy + r],
  ]
}

function crossPts(cx: number, cy: number, r: number): [number, number][] {
  const t = r * 0.35
  return [
    [cx - t, cy - r],
    [cx + t, cy - r],
    [cx + t, cy - t],
    [cx + r, cy - t],
    [cx + r, cy + t],
    [cx + t, cy + t],
    [cx + t, cy + r],
    [cx - t, cy + r],
    [cx - t, cy + t],
    [cx - r, cy + t],
    [cx - r, cy - t],
    [cx - t, cy - t],
  ]
}

function capsulePts(cx: number, cy: number, r: number): [number, number][] {
  // Approximate capsule as a stadium polygon (vertical).
  const pts: [number, number][] = []
  const h = r * 1.4
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI
    pts.push([cx + Math.cos(a) * r, cy - h + Math.sin(a) * r])
  }
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 + (i / 8) * Math.PI
    pts.push([cx + Math.cos(a) * r, cy + h + Math.sin(a) * r])
  }
  return pts
}

/** Round the corners of a simple convex polygon (canvas units). */
function roundPolygon(
  pts: readonly [number, number][],
  cornerR: number,
  segs = 3,
): [number, number][] {
  if (cornerR <= 1e-4 || pts.length < 3) return pts.map((p) => [p[0], p[1]] as [number, number])
  const n = pts.length
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]!
    const cur = pts[i]!
    const next = pts[(i + 1) % n]!
    const dx0 = prev[0] - cur[0]
    const dy0 = prev[1] - cur[1]
    const dx1 = next[0] - cur[0]
    const dy1 = next[1] - cur[1]
    const len0 = Math.hypot(dx0, dy0) || 1
    const len1 = Math.hypot(dx1, dy1) || 1
    const cut = Math.min(cornerR, len0 * 0.45, len1 * 0.45)
    const a: [number, number] = [cur[0] + (dx0 / len0) * cut, cur[1] + (dy0 / len0) * cut]
    const b: [number, number] = [cur[0] + (dx1 / len1) * cut, cur[1] + (dy1 / len1) * cut]
    out.push(a)
    for (let s = 1; s <= segs; s++) {
      const t = s / (segs + 1)
      // Quadratic Bezier through the corner for a soft fillet.
      out.push([
        (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * cur[0] + t * t * b[0],
        (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * cur[1] + t * t * b[1],
      ])
    }
    out.push(b)
  }
  return out
}

/** Emit one filled mark. Exported for quadtree / ring builders. */
export function emitMarkShape(opts: {
  mark: HalftoneMark
  cx: number
  cy: number
  r: number
  sides: number
  color: string
  /** Optional Y radius for stretched engraving diamonds. */
  ry?: number
  /** 0..1 corner roundness for polygonal marks. */
  cornerRound?: number
}): HalftonePrimitive | null {
  const { mark, cx, cy, r, sides, color, ry, cornerRound = 0 } = opts
  if (r < 1e-4) return null
  if (mark === 'circle') return { kind: 'circle', x: cx, y: cy, r, color }
  if (mark === 'ring') {
    const outer = regularPolygon(cx, cy, r, 24)
    const inner = regularPolygon(cx, cy, r * 0.55, 24, Math.PI / 2).reverse()
    return { kind: 'polygon', points: [...outer, ...inner], color }
  }
  const round = Math.max(0, Math.min(1, cornerRound)) * r * 0.55
  if (mark === 'square' || mark === 'roundrect') {
    const pts = squarePts(cx, cy, r)
    // roundrect always fillets; square uses the shared cornerRound slider.
    const rr = mark === 'roundrect' ? Math.max(round, r * 0.42) : round
    return { kind: 'polygon', points: rr > 0 ? roundPolygon(pts, rr, 4) : pts, color }
  }
  if (mark === 'diamond') {
    const pts = diamondPts(cx, cy, r, ry ?? r)
    return { kind: 'polygon', points: round > 0 ? roundPolygon(pts, round) : pts, color }
  }
  if (mark === 'triangle') {
    const pts = regularPolygon(cx, cy, r, 3)
    return { kind: 'polygon', points: round > 0 ? roundPolygon(pts, round * 0.7) : pts, color }
  }
  if (mark === 'hexagon') {
    const pts = regularPolygon(cx, cy, r, 6)
    return { kind: 'polygon', points: round > 0 ? roundPolygon(pts, round * 0.5) : pts, color }
  }
  if (mark === 'polygon') {
    const pts = regularPolygon(cx, cy, r, Math.max(3, sides | 0))
    return { kind: 'polygon', points: round > 0 ? roundPolygon(pts, round * 0.5) : pts, color }
  }
  if (mark === 'cross') return { kind: 'polygon', points: crossPts(cx, cy, r), color }
  if (mark === 'capsule') return { kind: 'polygon', points: capsulePts(cx, cy, r), color }
  return { kind: 'circle', x: cx, y: cy, r, color }
}

function pickMark(opts: {
  primary: HalftoneMark
  alt: HalftoneParams['markAlt']
  pattern: HalftoneMarkAltPattern
  col: number
  row: number
  index: number
  seed: number
}): HalftoneMark {
  const { primary, alt, pattern, col, row, index, seed } = opts
  if (alt === 'none') return primary
  let useAlt = false
  if (pattern === 'checker') useAlt = ((col + row) & 1) === 1
  else if (pattern === 'row') useAlt = (row & 1) === 1
  else if (pattern === 'column') useAlt = (col & 1) === 1
  else useAlt = ((hash2(col, row, seed + index) >>> 0) & 1) === 1
  return useAlt ? alt : primary
}

/** Place compact marks on lattice points. Returns primitives for one ink colour. */
export function buildLatticeMarks(
  field: ToneField,
  params: HalftoneParams,
  points: readonly LatticePoint[],
  color: string,
): HalftonePrimitive[] {
  const out: HalftonePrimitive[] = []
  const cell = Math.max(1, params.cellSize)
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    const a = sampleInkRect(field, params, {
      x0: p.x - p.hw,
      y0: p.y - p.hh,
      x1: p.x + p.hw,
      y1: p.y + p.hh,
    })
    const col = Math.floor(p.x / cell)
    const row = Math.floor(p.y / cell)
    const mark = pickMark({
      primary: params.mark,
      alt: params.markAlt,
      pattern: params.markAltPattern,
      col,
      row,
      index: i,
      seed: params.seed,
    })
    if (params.toneMode === 'threshold') {
      if (a < params.threshold) continue
      const r = (params.maxScale * cell) / 2
      const prim = emitMarkShape({
        mark,
        cx: p.x,
        cy: p.y,
        r,
        sides: params.sides,
        color,
        cornerRound: params.cornerRound,
      })
      if (prim) out.push(prim)
      continue
    }
    if (params.toneMode === 'density') {
      const thr = screenThreshold(params.screen, col, row, params.seed)
      if (a <= thr) continue
      const r = (params.maxScale * cell) / 2
      const prim = emitMarkShape({
        mark,
        cx: p.x,
        cy: p.y,
        r,
        sides: params.sides,
        color,
        cornerRound: params.cornerRound,
      })
      if (prim) out.push(prim)
      continue
    }
    // size
    const scale = markScale(a, params)
    if (scale <= 1e-4) continue
    const r = (scale * cell) / 2
    // Column engraving: stretch diamonds vertically so darks fuse into bars.
    const ry = params.grid === 'column' ? r * 1.45 : undefined
    const rx = params.grid === 'column' ? r * 0.85 : r
    const prim = emitMarkShape({
      mark,
      cx: p.x,
      cy: p.y,
      r: rx,
      ry,
      sides: params.sides,
      color,
      cornerRound: params.cornerRound,
    })
    if (prim) out.push(prim)
  }
  return out
}
