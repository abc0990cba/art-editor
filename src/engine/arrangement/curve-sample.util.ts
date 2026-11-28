/**
 * Shared curve sampling for construction-grid guides. Prefer true circles/arcs when possible; when
 * a path must be a polyline (CSS continuous corners, waves, roses), sample densely enough that
 * edges look smooth on the board at any zoom — never a visibly chopped polyline — while keeping
 * remesh interactive on dense Circles-in-squares grids.
 */

export type Pt2 = [number, number]

/**
 * Chord-length error target in board units. ~0.15 is ~2× tighter than the old 0.35 (which looked
 * faceted) while remesh on continuous fills stays interactive on the 240 plate.
 */
export const CURVE_CHORD_TOL = 0.15

/**
 * Number of steps for an arc of radius `r` spanning `spanRad` radians so the middle-of-chord error
 * stays under `tol`.
 */
export function arcSampleCount(r: number, spanRad: number, tol = CURVE_CHORD_TOL): number {
  const radius = Math.max(1e-3, r)
  const span = Math.max(1e-6, Math.abs(spanRad))
  // sagitta ≈ r (1 − cos(θ/2)) ≤ tol  →  θ ≤ 2 acos(1 − tol/r)
  const maxStep = 2 * Math.acos(Math.max(0, 1 - Math.min(1, tol / radius)))
  const n = Math.ceil(span / Math.max(1e-6, maxStep))
  return Math.max(12, Math.min(64, n))
}

/** Sample count for one continuous (cubic) corner of radius `r`. */
export function continuousCornerSampleCount(r: number, smooth = 0.85): number {
  const base = arcSampleCount(r, Math.PI / 2, CURVE_CHORD_TOL * (1.05 - 0.2 * smooth))
  return Math.max(16, Math.min(48, base + Math.round(smooth * 8)))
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

/** Dense polyline sample count for a curve of approximate length `len`. */
export function pathSampleCount(len: number, tol = CURVE_CHORD_TOL): number {
  const n = Math.ceil(Math.max(1, len) / Math.max(0.2, tol * 1.5))
  return Math.max(64, Math.min(384, n))
}

/**
 * Sample count for a sine wave across `boardLen` with given wavelength/amplitude — small
 * wavelengths must get more samples per period or the wave looks faceted.
 */
export function waveSampleCount(boardLen: number, wavelength: number, amp: number): number {
  const wl = Math.max(2, wavelength)
  const len = Math.max(1, boardLen)
  const periods = Math.max(1, len / wl)
  // curvature scale ≈ amp * (2π/wl)²; use an effective radius for chord sizing
  const effR = Math.max(2, (wl * wl) / (4 * Math.PI * Math.PI * Math.max(1, amp)))
  // ≥28 samples/period keeps short waves smooth; length floor covers shallow long waves
  const perPeriod = Math.max(28, arcSampleCount(effR, Math.PI * 2))
  const byCurvature = Math.ceil(periods * perPeriod)
  const byLength = pathSampleCount(len)
  return Math.max(96, Math.min(512, Math.max(byCurvature, byLength)))
}
