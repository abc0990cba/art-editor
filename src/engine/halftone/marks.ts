/** Compact mark synthesis: √area size mapping + density/threshold screens. */

import { blueNoise16 } from '../dither/blue-noise.ts'
import { BAYER8, thresholdAt } from '../dither/matrices.ts'
import { hash2 } from '../texture/core.ts'
import type { LatticePoint } from './grid.ts'
import type { HalftoneMark, HalftoneParams, HalftoneScreen } from './params.ts'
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

function emitMark(opts: {
  mark: HalftoneMark
  cx: number
  cy: number
  r: number
  sides: number
  color: string
  /** Optional Y radius for stretched engraving diamonds. */
  ry?: number
}): HalftonePrimitive | null {
  const { mark, cx, cy, r, sides, color, ry } = opts
  if (r < 1e-4) return null
  if (mark === 'circle') return { kind: 'circle', x: cx, y: cy, r, color }
  if (mark === 'ring') {
    const outer = regularPolygon(cx, cy, r, 24)
    const inner = regularPolygon(cx, cy, r * 0.55, 24, Math.PI / 2).reverse()
    return { kind: 'polygon', points: [...outer, ...inner], color }
  }
  if (mark === 'square') return { kind: 'polygon', points: squarePts(cx, cy, r), color }
  if (mark === 'diamond') {
    return { kind: 'polygon', points: diamondPts(cx, cy, r, ry ?? r), color }
  }
  if (mark === 'triangle') return { kind: 'polygon', points: regularPolygon(cx, cy, r, 3), color }
  if (mark === 'hexagon') return { kind: 'polygon', points: regularPolygon(cx, cy, r, 6), color }
  if (mark === 'polygon') {
    return { kind: 'polygon', points: regularPolygon(cx, cy, r, Math.max(3, sides | 0)), color }
  }
  if (mark === 'cross') return { kind: 'polygon', points: crossPts(cx, cy, r), color }
  if (mark === 'capsule') return { kind: 'polygon', points: capsulePts(cx, cy, r), color }
  return { kind: 'circle', x: cx, y: cy, r, color }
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
    if (params.toneMode === 'threshold') {
      if (a < params.threshold) continue
      const r = (params.maxScale * cell) / 2
      const prim = emitMark({
        mark: params.mark,
        cx: p.x,
        cy: p.y,
        r,
        sides: params.sides,
        color,
      })
      if (prim) out.push(prim)
      continue
    }
    if (params.toneMode === 'density') {
      const thr = screenThreshold(params.screen, col, row, params.seed)
      if (a <= thr) continue
      const r = (params.maxScale * cell) / 2
      const prim = emitMark({
        mark: params.mark,
        cx: p.x,
        cy: p.y,
        r,
        sides: params.sides,
        color,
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
    const prim = emitMark({
      mark: params.mark,
      cx: p.x,
      cy: p.y,
      r: rx,
      ry,
      sides: params.sides,
      color,
    })
    if (prim) out.push(prim)
  }
  return out
}
