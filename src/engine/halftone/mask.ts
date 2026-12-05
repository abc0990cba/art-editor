/**
 * Raster coverage masks for halftone layers (0 = outside, 255 = fully inside). Drawn with rect /
 * ellipse / polygon / lasso tools, then used to clip vector marks before composite.
 */

export type MaskDrawMode = 'replace' | 'add' | 'subtract'

export interface HalftoneMask {
  width: number
  height: number
  /** Row-major coverage, length = width * height, values 0..255. */
  data: Uint8Array
}

export function createEmptyMask(width: number, height: number): HalftoneMask {
  const w = Math.max(1, Math.floor(width))
  const h = Math.max(1, Math.floor(height))
  return { width: w, height: h, data: new Uint8Array(w * h) }
}

export function createFullMask(width: number, height: number): HalftoneMask {
  const mask = createEmptyMask(width, height)
  mask.data.fill(255)
  return mask
}

export function cloneMask(mask: HalftoneMask): HalftoneMask {
  return { width: mask.width, height: mask.height, data: mask.data.slice() }
}

export function invertMask(mask: HalftoneMask): HalftoneMask {
  const out = cloneMask(mask)
  for (let i = 0; i < out.data.length; i++) out.data[i] = 255 - (out.data[i] ?? 0)
  return out
}

/**
 * Subtract `cut` coverage from `dest` in place (dest &= ~cut). Same size required; mismatched sizes
 * are a no-op so callers can pre-resize.
 */
export function subtractMask(dest: HalftoneMask, cut: HalftoneMask): void {
  if (dest.width !== cut.width || dest.height !== cut.height) return
  for (let i = 0; i < dest.data.length; i++) {
    const c = cut.data[i] ?? 0
    if (c <= 0) continue
    const cur = dest.data[i] ?? 0
    dest.data[i] = Math.min(cur, 255 - c)
  }
}

/** Resize mask to canvas size (nearest). Tiny/huge sizes are clamped to ≥1. */
export function resizeMask(mask: HalftoneMask, width: number, height: number): HalftoneMask {
  const w = Math.max(1, Math.floor(width))
  const h = Math.max(1, Math.floor(height))
  if (mask.width === w && mask.height === h) return cloneMask(mask)
  const out = createEmptyMask(w, h)
  for (let y = 0; y < h; y++) {
    const sy = Math.min(mask.height - 1, Math.floor((y * mask.height) / h))
    for (let x = 0; x < w; x++) {
      const sx = Math.min(mask.width - 1, Math.floor((x * mask.width) / w))
      out.data[y * w + x] = mask.data[sy * mask.width + sx] ?? 0
    }
  }
  return out
}

/** Sample coverage 0..1 at canvas coordinates (clamped). */
export function sampleMask(mask: HalftoneMask, x: number, y: number): number {
  const w = mask.width
  const h = mask.height
  if (w < 1 || h < 1) return 0
  const ix = Math.max(0, Math.min(w - 1, Math.floor(x)))
  const iy = Math.max(0, Math.min(h - 1, Math.floor(y)))
  return (mask.data[iy * w + ix] ?? 0) / 255
}

function writeCoverage(mask: HalftoneMask, i: number, mode: MaskDrawMode, value: number): void {
  const v = Math.max(0, Math.min(255, value | 0))
  const cur = mask.data[i] ?? 0
  if (mode === 'replace') mask.data[i] = v
  else if (mode === 'add') mask.data[i] = Math.max(cur, v)
  else mask.data[i] = Math.min(cur, 255 - v)
}

/** Fill axis-aligned rect (inclusive bounds, canvas units). */
export function fillMaskRect(
  mask: HalftoneMask,
  rect: { x0: number; y0: number; x1: number; y1: number },
  mode: MaskDrawMode = 'replace',
): void {
  const x0 = Math.max(0, Math.floor(Math.min(rect.x0, rect.x1)))
  const x1 = Math.min(mask.width - 1, Math.floor(Math.max(rect.x0, rect.x1)))
  const y0 = Math.max(0, Math.floor(Math.min(rect.y0, rect.y1)))
  const y1 = Math.min(mask.height - 1, Math.floor(Math.max(rect.y0, rect.y1)))
  if (mode === 'replace') {
    // Outside stays; only paint the rect (callers that need clear-first use clear+fill).
  }
  for (let y = y0; y <= y1; y++) {
    const row = y * mask.width
    for (let x = x0; x <= x1; x++) writeCoverage(mask, row + x, mode, 255)
  }
}

/** Fill ellipse bounded by the axis-aligned box. */
export function fillMaskEllipse(
  mask: HalftoneMask,
  box: { x0: number; y0: number; x1: number; y1: number },
  mode: MaskDrawMode = 'replace',
): void {
  const minX = Math.min(box.x0, box.x1)
  const maxX = Math.max(box.x0, box.x1)
  const minY = Math.min(box.y0, box.y1)
  const maxY = Math.max(box.y0, box.y1)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const rx = Math.max(0.5, (maxX - minX) / 2)
  const ry = Math.max(0.5, (maxY - minY) / 2)
  const x0 = Math.max(0, Math.floor(minX))
  const x1 = Math.min(mask.width - 1, Math.ceil(maxX))
  const y0 = Math.max(0, Math.floor(minY))
  const y1 = Math.min(mask.height - 1, Math.ceil(maxY))
  const rx2 = rx * rx
  const ry2 = ry * ry
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    const row = y * mask.width
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) writeCoverage(mask, row + x, mode, 255)
    }
  }
}

/** Point-in-polygon (ray cast) fill for a closed polyline in canvas units. */
export function fillMaskPolygon(
  mask: HalftoneMask,
  points: readonly [number, number][],
  mode: MaskDrawMode = 'replace',
): void {
  if (points.length < 3) return
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const x0 = Math.max(0, Math.floor(minX))
  const x1 = Math.min(mask.width - 1, Math.ceil(maxX))
  const y0 = Math.max(0, Math.floor(minY))
  const y1 = Math.min(mask.height - 1, Math.ceil(maxY))
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5
    const row = y * mask.width
    for (let x = x0; x <= x1; x++) {
      if (pointInPolygon(x + 0.5, py, points)) writeCoverage(mask, row + x, mode, 255)
    }
  }
}

function pointInPolygon(x: number, y: number, pts: readonly [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i]![0]
    const yi = pts[i]![1]
    const xj = pts[j]![0]
    const yj = pts[j]![1]
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/** Serialize mask for IndexedDB (copy buffer). */
export function maskToTransferable(mask: HalftoneMask): {
  width: number
  height: number
  data: ArrayBuffer
} {
  return { width: mask.width, height: mask.height, data: mask.data.slice().buffer as ArrayBuffer }
}

/** Restore mask from storage; corrupt sizes fall back to full coverage of `fallbackW×fallbackH`. */
export function maskFromTransferable(
  raw: unknown,
  fallbackW: number,
  fallbackH: number,
): HalftoneMask {
  if (typeof raw !== 'object' || raw === null) return createFullMask(fallbackW, fallbackH)
  const r = raw as Record<string, unknown>
  const width = r['width']
  const height = r['height']
  const data = r['data']
  if (typeof width !== 'number' || typeof height !== 'number') {
    return createFullMask(fallbackW, fallbackH)
  }
  const w = Math.max(1, Math.floor(width))
  const h = Math.max(1, Math.floor(height))
  if (w * h > 8192 * 8192) return createFullMask(fallbackW, fallbackH)
  let bytes: Uint8Array | null = null
  if (data instanceof ArrayBuffer && data.byteLength === w * h) bytes = new Uint8Array(data)
  else if (data instanceof Uint8Array && data.length === w * h) bytes = data.slice()
  if (!bytes) return createFullMask(fallbackW, fallbackH)
  return { width: w, height: h, data: bytes }
}
