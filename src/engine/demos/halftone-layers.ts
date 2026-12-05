/**
 * Halftone multi-region example: synthetic portrait with nested exclusive masks (background · face
 * disk · face ring · eye spotlight), each with a different lattice.
 */

import {
  createEmptyMask,
  createFullMask,
  createHalftoneLayer,
  fillMaskEllipse,
  layerToTransferable,
  normalizeHalftoneParams,
  renderHalftoneLayers,
  subtractMask,
  type HalftoneMask,
  type HalftoneParams,
} from '../halftone/index.ts'
import type { ImportBitmap } from '../import/index.ts'

const W = 220
const H = 260
const OUT_W = 400
const OUT_H = 480

/** Soft portrait-like tone field (head + shoulders) for the example project. */
function portraitField(): ImportBitmap {
  const data = new Uint8ClampedArray(W * H * 4)
  const cx = W * 0.5
  const cy = H * 0.38
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / W
      const dy = (y - cy) / H
      const faceR = Math.sqrt(dx * dx * 1.15 + dy * dy * 1.35)
      const face = Math.max(0, 1 - faceR * 2.05)
      const hair = Math.exp(-(dx ** 2 * 18 + (dy + 0.22) ** 2 * 40)) * 0.55
      const eyeL = Math.exp(-((dx + 0.1) ** 2 + (dy + 0.02) ** 2) * 140) * 0.7
      const eyeR = Math.exp(-((dx - 0.1) ** 2 + (dy + 0.02) ** 2) * 140) * 0.7
      const mouth = Math.exp(-(dx ** 2 * 90 + (dy - 0.14) ** 2 * 220)) * 0.35
      const cheek = Math.exp(-((dx + 0.14) ** 2 + (dy - 0.06) ** 2) * 35) * 0.2
      const shoulder =
        y > H * 0.62 ? Math.max(0, 0.55 - Math.abs(dx) * 1.1 - (y / H - 0.7) * 0.8) : 0
      let v = 0.82 - face * 0.48 + cheek - eyeL - eyeR - mouth * 0.6 - hair * 0.35 - shoulder * 0.25
      v += Math.sin((x + y) * 0.09) * 0.02
      v = Math.max(0, Math.min(1, v))
      const g = Math.round(v * 255)
      const i = (y * W + x) * 4
      data[i] = g
      data[i + 1] = g
      data[i + 2] = g
      data[i + 3] = 255
    }
  }
  return { width: W, height: H, data }
}

function baseParams(patch: Partial<HalftoneParams>): HalftoneParams {
  return normalizeHalftoneParams({
    outputWidth: OUT_W,
    outputHeight: OUT_H,
    sampleResolution: W,
    cellSize: 12,
    lineSpacing: 12,
    blur: 0.6,
    merge: 0,
    includeBackground: true,
    background: '#f2efe8',
    ink: '#1a1a1a',
    fit: 'contain',
    placement: 'lattice',
    ...patch,
  })
}

function ellipseBox(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry }
}

function faceDisk(): HalftoneMask {
  const mask = createEmptyMask(OUT_W, OUT_H)
  fillMaskEllipse(mask, ellipseBox(OUT_W * 0.5, OUT_H * 0.38, OUT_W * 0.28, OUT_H * 0.3), 'replace')
  return mask
}

function faceRing(): HalftoneMask {
  const outer = createEmptyMask(OUT_W, OUT_H)
  fillMaskEllipse(
    outer,
    ellipseBox(OUT_W * 0.5, OUT_H * 0.38, OUT_W * 0.34, OUT_H * 0.36),
    'replace',
  )
  const inner = createEmptyMask(OUT_W, OUT_H)
  fillMaskEllipse(
    inner,
    ellipseBox(OUT_W * 0.5, OUT_H * 0.38, OUT_W * 0.26, OUT_H * 0.28),
    'replace',
  )
  subtractMask(outer, inner)
  return outer
}

function eyeSpot(): HalftoneMask {
  const mask = createEmptyMask(OUT_W, OUT_H)
  fillMaskEllipse(
    mask,
    ellipseBox(OUT_W * 0.4, OUT_H * 0.36, OUT_W * 0.07, OUT_H * 0.045),
    'replace',
  )
  return mask
}

function backgroundMask(cutParts: HalftoneMask[]): HalftoneMask {
  const mask = createFullMask(OUT_W, OUT_H)
  for (const cut of cutParts) subtractMask(mask, cut)
  return mask
}

/** Nested exclusive regions: background · face · ring · eye. */
export function buildHalftoneLayersDemo(): {
  source: { width: number; height: number; data: ArrayBuffer }
  sourceName: string
  params: HalftoneParams
  layers: Record<string, unknown>[]
  svg: string
  stats: unknown
} {
  const bitmap = portraitField()
  const face = faceDisk()
  const ring = faceRing()
  const eye = eyeSpot()
  // Keep regions exclusive: face under the ring band + eye spotlight.
  subtractMask(face, ring)
  subtractMask(face, eye)
  const bg = backgroundMask([face, ring, eye])

  const bgLayer = createHalftoneLayer(
    baseParams({
      grid: 'square',
      mark: 'circle',
      cellSize: 16,
      angle: 22,
      ink: '#2a2a2a',
      includeBackground: true,
    }),
    { id: 'demo-hl-bg', name: 'Background', mask: bg },
  )
  const faceLayer = createHalftoneLayer(
    baseParams({
      grid: 'hex',
      mark: 'circle',
      cellSize: 10,
      angle: 15,
      ink: '#1c1c1c',
      includeBackground: false,
    }),
    { id: 'demo-hl-face', name: 'Face disk', mask: face },
  )
  const ringLayer = createHalftoneLayer(
    baseParams({
      grid: 'line',
      placement: 'lattice',
      lineSpacing: 8,
      cellSize: 8,
      angle: -28,
      widthMin: 0.35,
      widthMax: 6,
      ink: '#222222',
      includeBackground: false,
    }),
    { id: 'demo-hl-ring', name: 'Face ring', mask: ring },
  )
  const eyeLayer = createHalftoneLayer(
    baseParams({
      grid: 'radial',
      mark: 'circle',
      cellSize: 7,
      angle: 0,
      ink: '#111111',
      includeBackground: false,
    }),
    { id: 'demo-hl-eye', name: 'Eye spot', mask: eye },
  )

  const layers = [bgLayer, faceLayer, ringLayer, eyeLayer]
  const result = renderHalftoneLayers(bitmap, layers, { budget: 16_000 })
  const copy = bitmap.data.slice()
  return {
    source: {
      width: bitmap.width,
      height: bitmap.height,
      data: copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength) as ArrayBuffer,
    },
    sourceName: 'halftone-regions-demo.png',
    params: faceLayer.params,
    layers: layers.map(layerToTransferable),
    svg: result.svg,
    stats: result.stats,
  }
}
