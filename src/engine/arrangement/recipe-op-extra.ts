/** Extra Grid Author ops: waves, spirals, roses, stars, arcs, diamond / triangle lattices. */
import { arcSampleCount, pathSampleCount } from './curve-sample.util.ts'
import { BOARD, type Primitive } from './geometry.ts'
import { parallels, seg } from './grids.ts'

const S = BOARD
const C = S / 2

export function waveGuides(o: {
  amplitude: number
  wavelength: number
  angle?: number
  count?: number
  phase?: number
  step?: number
}): Primitive[] {
  const amp = Math.max(1, o.amplitude)
  const wl = Math.max(8, o.wavelength)
  const angle = o.angle ?? 0
  const count = Math.max(1, Math.round(o.count ?? 5))
  const phase = ((o.phase ?? 0) * Math.PI) / 180
  // arc-length ≈ board diagonal of the wave path; keep chords under CURVE_CHORD_TOL
  const samples = pathSampleCount(S + amp * 2)
  const pitch = o.step ?? Math.max(8, (2 * amp) / Math.max(1, count - 1 || 1))
  const a = (angle * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const out: Primitive[] = []
  for (let row = 0; row < count; row++) {
    const mid = C + (row - (count - 1) / 2) * pitch
    let prev: [number, number] | null = null
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * S
      const u = t - C
      const v = mid - C + amp * Math.sin((t / wl) * Math.PI * 2 + phase)
      const x = C + u * cos - v * sin
      const y = C + u * sin + v * cos
      if (prev) out.push(seg(prev[0], prev[1], x, y))
      prev = [x, y]
    }
  }
  return out
}

export function spiralGuides(o: {
  turns: number
  spacing: number
  cx?: number
  cy?: number
  phase?: number
}): Primitive[] {
  const turns = Math.max(0.5, o.turns)
  const spacing = Math.max(2, o.spacing)
  const cx = o.cx ?? C
  const cy = o.cy ?? C
  const phase = ((o.phase ?? 0) * Math.PI) / 180
  // spiral arc length ≈ π turns² spacing; denser than the old 48/turn
  const steps = Math.max(96, Math.round(turns * 72))
  const out: Primitive[] = []
  let prev: [number, number] | null = null
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const ang = phase + t * turns * Math.PI * 2
    const r = spacing * t * turns
    const x = cx + r * Math.cos(ang)
    const y = cy + r * Math.sin(ang)
    if (prev) out.push(seg(prev[0], prev[1], x, y))
    prev = [x, y]
  }
  return out
}

export function roseGuides(o: {
  petals: number
  radius: number
  cx?: number
  cy?: number
}): Primitive[] {
  const petals = Math.max(2, Math.round(o.petals))
  const radius = Math.max(8, o.radius)
  const cx = o.cx ?? C
  const cy = o.cy ?? C
  const steps = Math.max(96, petals * 36)
  const out: Primitive[] = []
  let prev: [number, number] | null = null
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * Math.PI * 2
    const r = radius * Math.cos(petals * th)
    const x = cx + Math.abs(r) * Math.cos(th)
    const y = cy + Math.abs(r) * Math.sin(th)
    if (prev) out.push(seg(prev[0], prev[1], x, y))
    prev = [x, y]
  }
  return out
}

export function starGuides(o: {
  points: number
  rOuter: number
  rInner: number
  cx?: number
  cy?: number
}): Primitive[] {
  const n = Math.max(3, Math.round(o.points))
  const cx = o.cx ?? C
  const cy = o.cy ?? C
  const pts: [number, number][] = []
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? o.rOuter : o.rInner
    const a = (Math.PI / 180) * (i * (180 / n) - 90)
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]!
    return seg(p[0], p[1], q[0], q[1])
  })
}

export function arcGuides(o: {
  count: number
  step: number
  sweep: number
  cx?: number
  cy?: number
  phase?: number
}): Primitive[] {
  const count = Math.max(1, Math.round(o.count))
  const step = Math.max(4, o.step)
  const sweep = Math.max(10, Math.min(360, o.sweep))
  const cx = o.cx ?? C
  const cy = o.cy ?? C
  const phase0 = ((o.phase ?? 0) * Math.PI) / 180
  const sweepRad = (sweep * Math.PI) / 180
  const out: Primitive[] = []
  for (let k = 1; k <= count; k++) {
    const r = k * step
    const samples = arcSampleCount(r, sweepRad)
    let prev: [number, number] | null = null
    for (let i = 0; i <= samples; i++) {
      const a = phase0 + (i / samples) * sweepRad
      const x = cx + r * Math.cos(a)
      const y = cy + r * Math.sin(a)
      if (prev) out.push(seg(prev[0], prev[1], x, y))
      prev = [x, y]
    }
  }
  return out
}

export function diamondGuides(step: number): Primitive[] {
  // two diagonal parallel families ≈ diamond lattice
  const s = Math.max(4, step)
  return [...parallels(45, s), ...parallels(135, s)]
}

export function triLatticeGuides(step: number): Primitive[] {
  const s = Math.max(4, step)
  return [...parallels(0, s), ...parallels(60, s), ...parallels(120, s)]
}
