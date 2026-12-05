/** Variable-width line ribbons: parallel axes, local half-width from ink, dropout gaps, round caps. */

import { valueNoise } from '../texture/core.ts'
import type { HalftoneParams } from './params.ts'
import type { HalftonePrimitive } from './scene.ts'
import { sampleInkAt, type ToneField } from './tone.ts'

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

/** Build filled ribbon polygons for the line grid. Width ∝ ink (linear), not √ink. */
export function buildLineRibbons(
  field: ToneField,
  params: HalftoneParams,
  color: string,
  budget: number,
): HalftonePrimitive[] {
  const w = params.outputWidth
  const h = params.outputHeight
  const spacing = Math.max(1, params.lineSpacing)
  const angleRad = (params.angle * Math.PI) / 180
  // Axis direction (along the line) and perpendicular (across lines).
  const ax = Math.cos(angleRad + Math.PI / 2)
  const ay = Math.sin(angleRad + Math.PI / 2)
  const nx = Math.cos(angleRad)
  const ny = Math.sin(angleRad)
  const diag = Math.hypot(w, h)
  const lineCount = Math.ceil(diag / spacing) + 2
  const step = Math.max(spacing * 0.5, 1)
  const alongCount = Math.ceil(diag / step) + 2
  const rand = mulberry32(params.seed | 0)
  const out: HalftonePrimitive[] = []
  const cx = w / 2
  const cy = h / 2

  for (let li = -lineCount; li <= lineCount && out.length < budget; li++) {
    const offset = li * spacing
    const samples: { x: number; y: number; hw: number }[] = []
    for (let si = -alongCount; si <= alongCount; si++) {
      const t = si * step
      let x = cx + ax * t + nx * offset
      let y = cy + ay * t + ny * offset
      if (params.waveAmp > 0 && params.waveLen > 0) {
        const wave = Math.sin((t / params.waveLen) * Math.PI * 2) * params.waveAmp * spacing
        x += nx * wave
        y += ny * wave
      }
      if (params.warp > 0) {
        const n = valueNoise(x * 0.01, y * 0.01, params.seed) - 0.5
        x += nx * n * params.warp * spacing * 2
        y += ny * n * params.warp * spacing * 2
      }
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < -spacing ||
        y < -spacing ||
        x > w + spacing ||
        y > h + spacing
      ) {
        samples.push({ x, y, hw: -1 })
        continue
      }
      const ink = sampleInkAt(field, params, x, y)
      const widthFrac = params.widthMin + (params.widthMax - params.widthMin) * ink
      if (!(widthFrac >= params.dropout) || !Number.isFinite(widthFrac)) {
        samples.push({ x, y, hw: -1 })
        continue
      }
      const jitter = (rand() - 0.5) * params.jitter * spacing
      const hw = (widthFrac * spacing) / 2
      if (!(hw > 0)) {
        samples.push({ x, y, hw: -1 })
        continue
      }
      samples.push({
        x: x + nx * jitter,
        y: y + ny * jitter,
        hw,
      })
    }
    emitRuns({
      samples,
      nx,
      ny,
      ax,
      ay,
      cornerRound: params.cornerRound,
      color,
      out,
      budget,
    })
  }
  return out
}

/**
 * Concentric ring ribbons (engraved circles). Width ∝ ink; `cornerRound` softens radial edges via
 * extra samples / smoothed half-width.
 */
export function buildRingRibbons(
  field: ToneField,
  params: HalftoneParams,
  color: string,
  budget: number,
): HalftonePrimitive[] {
  const w = params.outputWidth
  const h = params.outputHeight
  const spacing = Math.max(1, params.cellSize)
  const cx = w / 2
  const cy = h / 2
  const maxR = 0.5 * Math.hypot(w, h) + spacing
  const rings = Math.ceil(maxR / spacing)
  const out: HalftonePrimitive[] = []
  const angle0 = (params.angle * Math.PI) / 180
  const round = Math.max(0, Math.min(1, params.cornerRound))

  for (let ri = 1; ri <= rings && out.length < budget; ri++) {
    const radius = ri * spacing
    const circ = 2 * Math.PI * radius
    const segs = Math.max(24, Math.ceil(circ / Math.max(spacing * (0.45 - round * 0.15), 1.5)))
    const samples: { x: number; y: number; hw: number; nx: number; ny: number }[] = []
    for (let i = 0; i <= segs; i++) {
      const a = angle0 + (i / segs) * Math.PI * 2
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      let x = cx + cos * radius
      let y = cy + sin * radius
      if (params.warp > 0) {
        const n = valueNoise(x * 0.01, y * 0.01, params.seed) - 0.5
        x += cos * n * params.warp * spacing * 2
        y += sin * n * params.warp * spacing * 2
      }
      if (x < -spacing || y < -spacing || x > w + spacing || y > h + spacing) {
        samples.push({ x, y, hw: -1, nx: cos, ny: sin })
        continue
      }
      const ink = sampleInkAt(field, params, x, y)
      const widthFrac = params.widthMin + (params.widthMax - params.widthMin) * ink
      if (!(widthFrac >= params.dropout) || !Number.isFinite(widthFrac)) {
        samples.push({ x, y, hw: -1, nx: cos, ny: sin })
        continue
      }
      const hw = (widthFrac * spacing) / 2
      samples.push({ x, y, hw: hw > 0 ? hw : -1, nx: cos, ny: sin })
    }
    emitRingRun({ samples, cornerRound: round, color, out, budget })
  }
  return out
}

/** Split continuous positive-hw runs into closed ribbon polygons with optional round caps. */
function emitRuns(opts: {
  samples: readonly { x: number; y: number; hw: number }[]
  nx: number
  ny: number
  ax: number
  ay: number
  cornerRound: number
  color: string
  out: HalftonePrimitive[]
  budget: number
}): void {
  const { samples, nx, ny, ax, ay, cornerRound, color, out, budget } = opts
  let run: { x: number; y: number; hw: number }[] = []
  const flush = () => {
    if (run.length < 2 || out.length >= budget) {
      run = []
      return
    }
    const smoothed = smoothHalfWidths(run, cornerRound)
    const left: [number, number][] = []
    const right: [number, number][] = []
    for (const s of smoothed) {
      left.push([s.x - nx * s.hw, s.y - ny * s.hw])
      right.push([s.x + nx * s.hw, s.y + ny * s.hw])
    }
    const points: [number, number][] = [...left]
    const round = Math.max(0, Math.min(1, cornerRound))
    if (round > 0.05) {
      const end = smoothed[smoothed.length - 1]!
      const start = smoothed[0]!
      appendCap(points, {
        x: end.x,
        y: end.y,
        nx,
        ny,
        hw: end.hw,
        ax,
        ay,
        dir: 1,
        round,
      })
      points.push(...right.reverse())
      appendCap(points, {
        x: start.x,
        y: start.y,
        nx,
        ny,
        hw: start.hw,
        ax,
        ay,
        dir: -1,
        round,
      })
    } else {
      points.push(...right.reverse())
    }
    out.push({ kind: 'ribbon', points, color })
    run = []
  }
  for (const s of samples) {
    if (!(s.hw > 0) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) {
      flush()
      continue
    }
    run.push(s)
  }
  flush()
}

function emitRingRun(opts: {
  samples: readonly { x: number; y: number; hw: number; nx: number; ny: number }[]
  cornerRound: number
  color: string
  out: HalftonePrimitive[]
  budget: number
}): void {
  const { samples, cornerRound, color, out, budget } = opts
  if (out.length >= budget) return
  const valid = samples.filter((s) => s.hw > 0 && Number.isFinite(s.x) && Number.isFinite(s.y))
  if (valid.length < 8) return
  const smoothed = smoothHalfWidths(valid, cornerRound)
  const outer: [number, number][] = []
  const inner: [number, number][] = []
  for (const s of smoothed) {
    outer.push([s.x + s.nx * s.hw, s.y + s.ny * s.hw])
    inner.push([s.x - s.nx * s.hw, s.y - s.ny * s.hw])
  }
  out.push({ kind: 'ribbon', points: [...outer, ...inner.reverse()], color })
}

function smoothHalfWidths<T extends { hw: number }>(run: readonly T[], cornerRound: number): T[] {
  const rounds = Math.round(Math.max(0, Math.min(1, cornerRound)) * 3)
  if (rounds === 0 || run.length < 3) return [...run]
  let cur = run.map((s) => ({ ...s }))
  for (let pass = 0; pass < rounds; pass++) {
    const next = cur.map((s) => ({ ...s }))
    for (let i = 1; i < cur.length - 1; i++) {
      next[i]!.hw = (cur[i - 1]!.hw + cur[i]!.hw + cur[i + 1]!.hw) / 3
    }
    cur = next
  }
  return cur
}

/**
 * Semicircle cap in the (n, a) basis. After left-edge points we sit at −n; sweep π→0 through +a·dir
 * to +n. At the start (dir=−1) the same sweep closes the other end.
 */
function appendCap(
  points: [number, number][],
  opts: {
    x: number
    y: number
    nx: number
    ny: number
    hw: number
    ax: number
    ay: number
    dir: 1 | -1
    round: number
  },
): void {
  const { x, y, nx, ny, hw, ax, ay, dir, round } = opts
  const segs = Math.max(4, Math.round(4 + round * 6))
  for (let i = 1; i < segs; i++) {
    const ang = Math.PI - (i / segs) * Math.PI
    const px = x + Math.cos(ang) * nx * hw + Math.sin(ang) * ax * hw * dir
    const py = y + Math.cos(ang) * ny * hw + Math.sin(ang) * ay * hw * dir
    points.push([px, py])
  }
}
