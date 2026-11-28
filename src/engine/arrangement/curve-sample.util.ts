/**
 * Shared curve sampling for construction-grid guides. Prefer true circles/arcs when possible; when
 * a path must be a polyline (CSS continuous corners, waves, roses), sample densely enough that
 * edges look smooth on the board without exploding the arrangement mesh.
 */

export type Pt2 = [number, number]

/** Chord-length error target in board units for polyline approximations. */
export const CURVE_CHORD_TOL = 0.35

/**
 * Number of steps for an arc of radius `r` spanning `spanRad` radians so the middle-of-chord error
 * stays under `tol`. Clamped to keep remesh interactive on dense grids.
 */
export function arcSampleCount(r: number, spanRad: number, tol = CURVE_CHORD_TOL): number {
  const radius = Math.max(1e-3, r)
  const span = Math.max(1e-6, Math.abs(spanRad))
  // sagitta ≈ r (1 − cos(θ/2)) ≤ tol  →  θ ≤ 2 acos(1 − tol/r)
  const maxStep = 2 * Math.acos(Math.max(0, 1 - Math.min(1, tol / radius)))
  const n = Math.ceil(span / Math.max(1e-6, maxStep))
  return Math.max(8, Math.min(48, n))
}

/** Sample count for one continuous (cubic) corner of radius `r`. */
export function continuousCornerSampleCount(r: number, smooth = 0.85): number {
  // Continuous corners span ~90° of visual turn; denser when smoother / larger.
  const base = arcSampleCount(r, Math.PI / 2, CURVE_CHORD_TOL * (1.1 - 0.25 * smooth))
  return Math.max(12, Math.min(36, base + Math.round(smooth * 6)))
}

function cubicAt(a: Pt2, b: Pt2, c: Pt2, d: Pt2, t: number): Pt2 {
  const u = 1 - t
  const uu = u * u
  const tt = t * t
  return [
    uu * u * a[0] + 3 * uu * t * b[0] + 3 * u * tt * c[0] + tt * t * d[0],
    uu * u * a[1] + 3 * uu * t * b[1] + 3 * u * tt * c[1] + tt * t * d[1],
  ]
}

/**
 * Uniform cubic samples (open). Prefer this over adaptive recursion so guide topology stays stable
 * across tiny param nudges (same vertex count → cheaper remesh).
 */
export function sampleCubic(a: Pt2, b: Pt2, c: Pt2, d: Pt2, samples: number): Pt2[] {
  const n = Math.max(2, Math.round(samples))
  const out: Pt2[] = []
  for (let i = 0; i <= n; i++) out.push(cubicAt(a, b, c, d, i / n))
  return out
}

/** Dense polyline sample count for a full-board curve of approximate length `len`. */
export function pathSampleCount(len: number, tol = CURVE_CHORD_TOL): number {
  const n = Math.ceil(Math.max(1, len) / Math.max(0.25, tol * 2))
  return Math.max(48, Math.min(256, n))
}
