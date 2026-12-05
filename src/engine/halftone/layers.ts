/**
 * Halftone layer stack: each layer owns params + an optional raster mask. Composite renders every
 * visible layer and clips marks before merging into one scene/SVG.
 */

import {
  createFullMask,
  maskFromTransferable,
  maskToTransferable,
  resizeMask,
  type HalftoneMask,
} from './mask.ts'
import { normalizeHalftoneParams, type HalftoneParams } from './params.ts'

export interface HalftoneLayer {
  id: string
  name: string
  visible: boolean
  locked: boolean
  params: HalftoneParams
  /** Null = treat as full canvas coverage when compositing */
  mask: HalftoneMask | null
}

let layerSeq = 1

export function newHalftoneLayerId(): string {
  return `hl-${Date.now().toString(36)}-${(layerSeq++).toString(36)}`
}

export function createHalftoneLayer(
  params: HalftoneParams,
  opts?: { id?: string; name?: string; mask?: HalftoneMask | null },
): HalftoneLayer {
  return {
    id: opts?.id ?? newHalftoneLayerId(),
    name: opts?.name ?? 'Layer',
    visible: true,
    locked: false,
    params: normalizeHalftoneParams(params),
    mask: opts?.mask === undefined ? null : opts.mask,
  }
}

/** One full-coverage layer from the current (legacy single-stack) params. */
export function defaultHalftoneLayers(params: HalftoneParams): HalftoneLayer[] {
  const p = normalizeHalftoneParams(params)
  return [
    createHalftoneLayer(p, {
      name: 'Base',
      mask: createFullMask(p.outputWidth, p.outputHeight),
    }),
  ]
}

export function ensureLayerMask(layer: HalftoneLayer, w: number, h: number): HalftoneMask {
  if (layer.mask && layer.mask.width === w && layer.mask.height === h) return layer.mask
  if (layer.mask) return resizeMask(layer.mask, w, h)
  return createFullMask(w, h)
}

/** Normalize a stored / partial layer blob. */
export function normalizeHalftoneLayer(
  raw: unknown,
  fallbackParams: HalftoneParams,
  index = 0,
): HalftoneLayer {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const params = normalizeHalftoneParams(r['params'] ?? fallbackParams)
  const id = typeof r['id'] === 'string' && r['id'] ? r['id'] : newHalftoneLayerId()
  const name =
    typeof r['name'] === 'string' && r['name'] ? r['name'] : `Layer ${Math.max(1, index + 1)}`
  const visible = r['visible'] !== false
  const locked = r['locked'] === true
  const mask =
    r['mask'] == null
      ? createFullMask(params.outputWidth, params.outputHeight)
      : maskFromTransferable(r['mask'], params.outputWidth, params.outputHeight)
  return { id, name, visible, locked, params, mask }
}

export function normalizeHalftoneLayers(
  raw: unknown,
  fallbackParams: HalftoneParams,
): HalftoneLayer[] {
  if (!Array.isArray(raw) || raw.length === 0) return defaultHalftoneLayers(fallbackParams)
  return raw.map((item, i) => normalizeHalftoneLayer(item, fallbackParams, i))
}

export function layerToTransferable(layer: HalftoneLayer): Record<string, unknown> {
  return {
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    params: layer.params,
    mask: layer.mask ? maskToTransferable(layer.mask) : null,
  }
}
