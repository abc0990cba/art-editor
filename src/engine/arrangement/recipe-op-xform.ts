/** Post-process recipe-op primitives: scale / rotate about board centre, then optional symmetry. */
import { BOARD, type Primitive } from './geometry.ts'

const C = BOARD / 2

export type RecipeOpSym = 'none' | 'mirrorX' | 'mirrorY' | 'quad' | 'diag' | 'radial'

export const RECIPE_OP_SYM_MODES: readonly RecipeOpSym[] = [
  'none',
  'mirrorX',
  'mirrorY',
  'quad',
  'diag',
  'radial',
]

export function isRecipeOpSym(v: unknown): v is RecipeOpSym {
  return (
    v === 'none' ||
    v === 'mirrorX' ||
    v === 'mirrorY' ||
    v === 'quad' ||
    v === 'diag' ||
    v === 'radial'
  )
}

/** Shared authoring meta on every recipe layer. */
export type RecipeOpMeta = {
  label?: string
  /** 0..1 — below ~0.02 the layer is skipped; otherwise included in the mesh. */
  opacity?: number
  /** Degrees about board centre. */
  rotation?: number
  /** Uniform scale about board centre (default 1). */
  scale?: number
  /** Lattice / pattern phase offset in BOARD units (after scale+rotate). */
  shiftX?: number
  shiftY?: number
  sym?: RecipeOpSym
  /** Radial fold count when sym === 'radial' (3–24). */
  folds?: number
}

function mapPoint(
  x: number,
  y: number,
  fn: (x: number, y: number) => [number, number],
): [number, number] {
  return fn(x, y)
}

function mapPrim(p: Primitive, fn: (x: number, y: number) => [number, number]): Primitive {
  if (p.kind === 'seg') {
    const [x1, y1] = mapPoint(p.x1, p.y1, fn)
    const [x2, y2] = mapPoint(p.x2, p.y2, fn)
    return { ...p, x1, y1, x2, y2 }
  }
  const [cx, cy] = mapPoint(p.cx, p.cy, fn)
  return { ...p, cx, cy }
}

function scaleAbout(prims: readonly Primitive[], s: number): Primitive[] {
  if (s === 1) return prims.slice()
  return prims.map((p) => {
    if (p.kind === 'seg') {
      return {
        ...p,
        x1: C + (p.x1 - C) * s,
        y1: C + (p.y1 - C) * s,
        x2: C + (p.x2 - C) * s,
        y2: C + (p.y2 - C) * s,
      }
    }
    return {
      ...p,
      cx: C + (p.cx - C) * s,
      cy: C + (p.cy - C) * s,
      r: Math.max(0.5, p.r * s),
    }
  })
}

function rotateAbout(prims: readonly Primitive[], deg: number): Primitive[] {
  if (deg % 360 === 0) return prims.slice()
  const a = (deg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  return prims.map((p) =>
    mapPrim(p, (x, y) => {
      const dx = x - C
      const dy = y - C
      return [C + dx * cos - dy * sin, C + dx * sin + dy * cos]
    }),
  )
}

function mirrorX(prims: readonly Primitive[]): Primitive[] {
  return prims.map((p) => mapPrim(p, (x, y) => [2 * C - x, y]))
}

function mirrorY(prims: readonly Primitive[]): Primitive[] {
  return prims.map((p) => mapPrim(p, (x, y) => [x, 2 * C - y]))
}

function swapXY(prims: readonly Primitive[]): Primitive[] {
  return prims.map((p) => mapPrim(p, (x, y) => [y, x]))
}

function rotateCopies(prims: readonly Primitive[], folds: number): Primitive[] {
  const n = Math.max(3, Math.min(24, Math.round(folds)))
  const out: Primitive[] = []
  for (let k = 0; k < n; k++) {
    out.push(...rotateAbout(prims, (360 * k) / n))
  }
  return out
}

function expandSym(prims: readonly Primitive[], sym: RecipeOpSym, folds: number): Primitive[] {
  if (sym === 'none') return prims.slice()
  if (sym === 'mirrorX') return [...prims, ...mirrorX(prims)]
  if (sym === 'mirrorY') return [...prims, ...mirrorY(prims)]
  if (sym === 'quad') {
    const mx = mirrorX(prims)
    const my = mirrorY(prims)
    const mxy = mirrorY(mx)
    return [...prims, ...mx, ...my, ...mxy]
  }
  if (sym === 'diag') {
    const mx = mirrorX(prims)
    const my = mirrorY(prims)
    const mxy = mirrorY(mx)
    const sw = swapXY(prims)
    return [
      ...prims,
      ...mx,
      ...my,
      ...mxy,
      ...sw,
      ...mirrorX(sw),
      ...mirrorY(sw),
      ...mirrorY(mirrorX(sw)),
    ]
  }
  if (sym === 'radial') return rotateCopies(prims, folds)
  return prims.slice()
}

function shiftBy(prims: readonly Primitive[], dx: number, dy: number): Primitive[] {
  if (dx === 0 && dy === 0) return prims.slice()
  return prims.map((p) => {
    if (p.kind === 'seg') {
      return { ...p, x1: p.x1 + dx, y1: p.y1 + dy, x2: p.x2 + dx, y2: p.y2 + dy }
    }
    return { ...p, cx: p.cx + dx, cy: p.cy + dy }
  })
}

/** Apply scale → rotation → shift → symmetry to a layer's compiled guides. */
export function applyRecipeOpXform(prims: readonly Primitive[], meta: RecipeOpMeta): Primitive[] {
  const scaled = scaleAbout(prims, meta.scale ?? 1)
  const rotated = rotateAbout(scaled, meta.rotation ?? 0)
  const shifted = shiftBy(rotated, meta.shiftX ?? 0, meta.shiftY ?? 0)
  return expandSym(shifted, meta.sym ?? 'none', meta.folds ?? 6)
}
