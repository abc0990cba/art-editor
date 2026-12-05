/**
 * Sampling lattices for the halftone converter (canvas units, budget-capped). When angle ≠ 0 the
 * source lattice is expanded to the canvas diagonal so rotation never leaves empty corners.
 */

import { EXPORT_MARK_BUDGET } from './bounds.ts'
import type { HalftoneParams } from './params.ts'

export interface LatticePoint {
  x: number
  y: number
  /** Cell half-extent used for rectangular tone averages */
  hw: number
  hh: number
}

type PushFn = (x: number, y: number, hw: number, hh: number) => void

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function rotate(
  x: number,
  y: number,
  cx: number,
  cy: number,
  deg: number,
): { x: number; y: number } {
  if (deg === 0) return { x, y }
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = x - cx
  const dy = y - cy
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
}

/**
 * Half-extent of the pre-rotation lattice. Axis-aligned grids span the longer canvas side; rotated
 * grids expand to the diagonal so corners never go empty.
 */
function latticeHalfExtent(w: number, h: number, cell: number, angle: number): number {
  if (angle === 0 || angle === 180) return 0.5 * Math.max(w, h) + cell
  return 0.5 * Math.hypot(w, h) + cell * 2
}

function fillRectLattice(
  push: PushFn,
  opts: { cx: number; cy: number; pad: number; colW: number; rowH: number; budget: number },
): void {
  const { cx, cy, pad, colW, rowH, budget } = opts
  const x0 = cx - pad
  const y0 = cy - pad
  const cols = Math.ceil((pad * 2) / colW) + 2
  const rows = Math.ceil((pad * 2) / rowH) + 2
  let n = 0
  for (let row = 0; row <= rows && n < budget; row++) {
    for (let col = 0; col <= cols && n < budget; col++) {
      push(x0 + col * colW, y0 + row * rowH, colW * 0.5, rowH * 0.5)
      n++
    }
  }
}

function fillHexLattice(
  push: PushFn,
  opts: { cx: number; cy: number; pad: number; cell: number; budget: number },
): void {
  const { cx, cy, pad, cell, budget } = opts
  const rowH = cell * 0.8660254037844386
  const x0 = cx - pad
  const y0 = cy - pad
  const cols = Math.ceil((pad * 2) / cell) + 2
  const rows = Math.ceil((pad * 2) / rowH) + 2
  let n = 0
  for (let row = 0; row <= rows && n < budget; row++) {
    const y = y0 + row * rowH
    const odd = row & 1
    for (let col = 0; col <= cols && n < budget; col++) {
      push(x0 + col * cell + (odd ? cell * 0.5 : 0), y, cell * 0.5, rowH * 0.5)
      n++
    }
  }
}

function fillRadialLattice(
  push: PushFn,
  opts: {
    cx: number
    cy: number
    w: number
    h: number
    cell: number
    angle: number
    budget: number
  },
): void {
  const { cx, cy, w, h, cell, angle, budget } = opts
  push(cx, cy, cell * 0.5, cell * 0.5)
  const maxR = 0.5 * Math.hypot(w, h) + cell
  const rings = Math.ceil(maxR / cell)
  let n = 1
  for (let r = 1; r <= rings && n < budget; r++) {
    const radius = r * cell
    const count = Math.max(6, Math.round((2 * Math.PI * radius) / cell))
    for (let i = 0; i < count && n < budget; i++) {
      const a = (i / count) * Math.PI * 2 + (angle * Math.PI) / 180
      push(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cell * 0.5, cell * 0.5)
      n++
    }
  }
}

/** Golden-angle (Vogel) spiral — Halftone Maker “phyllotaxis” packing. */
function fillPhyllotaxisLattice(
  push: PushFn,
  opts: {
    cx: number
    cy: number
    w: number
    h: number
    cell: number
    angle: number
    budget: number
  },
): void {
  const { cx, cy, w, h, cell, angle, budget } = opts
  const maxR = 0.5 * Math.hypot(w, h) + cell
  const golden = Math.PI * (3 - Math.sqrt(5))
  const angle0 = (angle * Math.PI) / 180
  const count = Math.min(budget, Math.ceil((maxR / cell) ** 2) + 8)
  const scale = cell * 0.55
  for (let i = 0; i < count; i++) {
    const r = scale * Math.sqrt(i)
    if (r > maxR) break
    const a = i * golden + angle0
    push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cell * 0.5, cell * 0.5)
  }
}

/** Lattice centres over the output canvas. `budget` caps the list (export vs draft). */
export function buildLattice(
  params: HalftoneParams,
  budget: number = EXPORT_MARK_BUDGET,
): LatticePoint[] {
  const w = params.outputWidth
  const h = params.outputHeight
  const cell = Math.max(1, params.grid === 'line' ? params.lineSpacing : params.cellSize)
  const cx = w / 2
  const cy = h / 2
  const pad = latticeHalfExtent(w, h, cell, params.angle)
  const rand = mulberry32(params.seed | 0)
  const out: LatticePoint[] = []
  const push: PushFn = (x, y, hw, hh) => {
    if (out.length >= budget) return
    const jx = (rand() - 0.5) * 2 * params.jitter * cell
    const jy = (rand() - 0.5) * 2 * params.jitter * cell
    const p = rotate(x + jx, y + jy, cx, cy, params.angle)
    if (p.x < -cell || p.y < -cell || p.x > w + cell || p.y > h + cell) return
    out.push({ x: p.x, y: p.y, hw, hh })
  }

  const grid = params.grid
  if (grid === 'hex' || grid === 'triangle') {
    fillHexLattice(push, { cx, cy, pad, cell, budget })
    return out
  }
  if (grid === 'radial') {
    fillRadialLattice(push, { cx, cy, w, h, cell, angle: params.angle, budget })
    return out
  }
  if (grid === 'phyllotaxis') {
    fillPhyllotaxisLattice(push, { cx, cy, w, h, cell, angle: params.angle, budget })
    return out
  }
  if (grid === 'column') {
    fillRectLattice(push, { cx, cy, pad, colW: cell, rowH: cell * 0.55, budget })
    return out
  }
  // square / ring (ring ribbons skip lattice) / line (ribbons skip lattice)
  fillRectLattice(push, { cx, cy, pad, colW: cell, rowH: cell, budget })
  return out
}

/**
 * Size the output canvas from a source bitmap so the long side equals `longSide` (usually the
 * sample resolution). Preserves aspect ratio.
 */
export function canvasSizeFromBitmap(
  width: number,
  height: number,
  longSide: number,
): { outputWidth: number; outputHeight: number } {
  const long = Math.max(1, Math.max(width, height))
  const scale = Math.max(64, longSide) / long
  return {
    outputWidth: Math.max(64, Math.round(width * scale)),
    outputHeight: Math.max(64, Math.round(height * scale)),
  }
}

/** Sensible default cell step from canvas short side (~40 cells across). */
export function defaultCellSize(outputWidth: number, outputHeight: number): number {
  const short = Math.min(outputWidth, outputHeight)
  return Math.max(4, Math.round((short / 40) * 2) / 2)
}
