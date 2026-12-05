/** Variable-width line ribbons: parallel axes, local half-width from ink, dropout gaps. */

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
    emitRuns({ samples, nx, ny, color, out, budget })
  }
  return out
}

/** Split continuous positive-hw runs into closed ribbon polygons. */
function emitRuns(opts: {
  samples: readonly { x: number; y: number; hw: number }[]
  nx: number
  ny: number
  color: string
  out: HalftonePrimitive[]
  budget: number
}): void {
  const { samples, nx, ny, color, out, budget } = opts
  let run: { x: number; y: number; hw: number }[] = []
  const flush = () => {
    if (run.length < 2 || out.length >= budget) {
      run = []
      return
    }
    const left: [number, number][] = []
    const right: [number, number][] = []
    for (const s of run) {
      left.push([s.x - nx * s.hw, s.y - ny * s.hw])
      right.push([s.x + nx * s.hw, s.y + ny * s.hw])
    }
    const points: [number, number][] = [...left, ...right.reverse()]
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
