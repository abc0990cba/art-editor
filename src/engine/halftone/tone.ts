/** Luminance field for the halftone converter: fit → blur → Rec.709 luma → tone mapping. */

import type { ImportBitmap } from '../import/index.ts'
import { gaussianBlurRGBA } from '../import/ops.ts'
import type { HalftoneFit, HalftoneParams } from './params.ts'

export interface ToneField {
  width: number
  height: number
  /** Ink coverage a ∈ [0,1], row-major; 1 = full ink (dark). */
  ink: Float32Array
}

function sampleSize(params: HalftoneParams): { sw: number; sh: number } {
  const long = Math.max(params.outputWidth, params.outputHeight)
  const scale = params.sampleResolution / Math.max(1, long)
  return {
    sw: Math.max(1, Math.round(params.outputWidth * scale)),
    sh: Math.max(1, Math.round(params.outputHeight * scale)),
  }
}

/** Map source pixel (sx,sy) into sample canvas under fit mode. */
function mapFit(
  fit: HalftoneFit,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): { scaleX: number; scaleY: number; ox: number; oy: number } {
  if (fit === 'stretch') {
    return { scaleX: srcW / dstW, scaleY: srcH / dstH, ox: 0, oy: 0 }
  }
  const sx = dstW / srcW
  const sy = dstH / srcH
  const s = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy)
  const dw = srcW * s
  const dh = srcH * s
  return {
    scaleX: 1 / s,
    scaleY: 1 / s,
    ox: (dstW - dw) / 2,
    oy: (dstH - dh) / 2,
  }
}

function luma709(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function percentile(sorted: Float32Array, p: number): number {
  if (sorted.length === 0) return 0
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))
  return sorted[i]!
}

/**
 * Build the ink field for `params` from an RGBA bitmap. Empty / fully transparent pixels become
 * zero ink (no marks).
 */
export function buildToneField(bitmap: ImportBitmap, params: HalftoneParams): ToneField {
  const { sw, sh } = sampleSize(params)
  const rgba = new Float64Array(sw * sh * 4)
  const { scaleX, scaleY, ox, oy } = mapFit(params.fit, bitmap.width, bitmap.height, sw, sh)
  const src = bitmap.data

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const sx = Math.floor((x - ox) * scaleX)
      const sy = Math.floor((y - oy) * scaleY)
      const di = (y * sw + x) * 4
      if (sx < 0 || sy < 0 || sx >= bitmap.width || sy >= bitmap.height) {
        rgba[di] = 255
        rgba[di + 1] = 255
        rgba[di + 2] = 255
        rgba[di + 3] = 255
        continue
      }
      const si = (sy * bitmap.width + sx) * 4
      rgba[di] = src[si]!
      rgba[di + 1] = src[si + 1]!
      rgba[di + 2] = src[si + 2]!
      rgba[di + 3] = src[si + 3]!
    }
  }

  if (params.blur > 0) gaussianBlurRGBA(rgba, sw, sh, params.blur)

  const luma = new Float32Array(sw * sh)
  for (let i = 0; i < sw * sh; i++) {
    const a = rgba[i * 4 + 3]! / 255
    if (a < 0.02) {
      luma[i] = 1
      continue
    }
    luma[i] = luma709(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!)
  }

  if (params.autoTone || params.normalize) {
    const tmp = Float32Array.from(luma)
    tmp.sort()
    let lo = 0
    let hi = 1
    if (params.autoTone) {
      lo = percentile(tmp, 0.02)
      hi = percentile(tmp, 0.98)
    } else {
      lo = tmp[0]!
      hi = tmp[tmp.length - 1]!
    }
    const span = Math.max(1e-6, hi - lo)
    for (let i = 0; i < luma.length; i++) {
      luma[i] = Math.min(1, Math.max(0, (luma[i]! - lo) / span))
    }
  }

  const gamma = Math.max(0.01, params.gamma)
  const contrast = params.contrast
  const ink = new Float32Array(sw * sh)
  const black = params.black
  const white = Math.max(black + 0.02, params.white)
  const span = white - black

  for (let i = 0; i < luma.length; i++) {
    let L = luma[i]! ** gamma
    L = (L - 0.5) * (1 + contrast) + 0.5
    L = Math.min(1, Math.max(0, (L - black) / span))
    let a = 1 - L
    if (params.invert) a = 1 - a
    ink[i] = Math.min(1, Math.max(0, a))
  }

  return { width: sw, height: sh, ink }
}

/** Average ink over the axis-aligned rectangle in output units, mapped into the sample field. */
export function sampleInkRect(
  field: ToneField,
  params: HalftoneParams,
  box: { x0: number; y0: number; x1: number; y1: number },
): number {
  const sx0 = Math.floor((Math.min(box.x0, box.x1) / params.outputWidth) * field.width)
  const sx1 = Math.ceil((Math.max(box.x0, box.x1) / params.outputWidth) * field.width)
  const sy0 = Math.floor((Math.min(box.y0, box.y1) / params.outputHeight) * field.height)
  const sy1 = Math.ceil((Math.max(box.y0, box.y1) / params.outputHeight) * field.height)
  const left = Math.max(0, sx0)
  const right = Math.min(field.width, sx1)
  const top = Math.max(0, sy0)
  const bottom = Math.min(field.height, sy1)
  if (right <= left || bottom <= top) return 0
  let sum = 0
  let n = 0
  for (let y = top; y < bottom; y++) {
    const row = y * field.width
    for (let x = left; x < right; x++) {
      sum += field.ink[row + x]!
      n++
    }
  }
  return n === 0 ? 0 : sum / n
}

/** Bilinear sample at a single output-space point. Outside the canvas → 0 ink. */
export function sampleInkAt(
  field: ToneField,
  params: HalftoneParams,
  x: number,
  y: number,
): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0
  if (x < 0 || y < 0 || x > params.outputWidth || y > params.outputHeight) return 0
  const u = (x / params.outputWidth) * (field.width - 1)
  const v = (y / params.outputHeight) * (field.height - 1)
  const x0 = Math.max(0, Math.min(field.width - 1, Math.floor(u)))
  const y0 = Math.max(0, Math.min(field.height - 1, Math.floor(v)))
  const x1 = Math.min(field.width - 1, x0 + 1)
  const y1 = Math.min(field.height - 1, y0 + 1)
  const tx = u - Math.floor(u)
  const ty = v - Math.floor(v)
  const i00 = field.ink[y0 * field.width + x0]!
  const i10 = field.ink[y0 * field.width + x1]!
  const i01 = field.ink[y1 * field.width + x0]!
  const i11 = field.ink[y1 * field.width + x1]!
  const a = i00 * (1 - tx) * (1 - ty) + i10 * tx * (1 - ty) + i01 * (1 - tx) * ty + i11 * tx * ty
  return Number.isFinite(a) ? a : 0
}
