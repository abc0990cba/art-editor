/** Full raster → HalftoneScene → SVG entry point (single layer or multi-layer composite). */

import type { ImportBitmap } from '../import/index.ts'
import { EXPORT_MARK_BUDGET } from './bounds.ts'
import { clipPrimitivesByMask } from './clip.ts'
import { buildLattice } from './grid.ts'
import { normalizeHalftoneLayers } from './layers.ts'
import { buildLineRibbons, buildRingRibbons } from './lines.ts'
import { buildLatticeMarks } from './marks.ts'
import { applyMetaballMerge } from './merge.ts'
import { normalizeHalftoneParams, type HalftoneParams } from './params.ts'
import { plateInkScale, resolvePlates } from './plates.ts'
import { buildQuadtreeMarks } from './quadtree.ts'
import type { HalftonePrimitive, HalftoneScene, HalftoneStats } from './scene.ts'
import { buildStippleMarks } from './stipple.ts'
import { sceneToSvg } from './svg.ts'
import { buildToneField, type ToneField } from './tone.ts'

export interface HalftoneResult {
  svg: string
  scene: HalftoneScene
  stats: HalftoneStats
}

export interface RenderHalftoneOptions {
  /** Cap on marks (draft preview vs export). */
  budget?: number
  /** When true, wrap multi-ink plates in `<g>`. */
  groupPlates?: boolean
}

function scaleField(field: ToneField, scale: number): ToneField {
  if (scale >= 0.999) return field
  const ink = new Float32Array(field.ink.length)
  for (let i = 0; i < ink.length; i++) ink[i] = field.ink[i]! * scale
  return { width: field.width, height: field.height, ink }
}

function buildPlatePrimitives(
  field: ToneField,
  params: HalftoneParams,
  color: string,
  budget: number,
): HalftonePrimitive[] {
  if (params.placement === 'stipple') {
    return buildStippleMarks(field, params, color, budget)
  }
  if (params.placement === 'quadtree') {
    return buildQuadtreeMarks(field, params, color, budget)
  }
  if (params.grid === 'line') {
    return buildLineRibbons(field, params, color, budget)
  }
  if (params.grid === 'ring') {
    return buildRingRibbons(field, params, color, budget)
  }
  const points = buildLattice(params, budget)
  return buildLatticeMarks(field, params, points, color)
}

export interface RenderHalftoneLayerOptions extends RenderHalftoneOptions {
  /** Soft-scale circles by mask coverage (default false = hard threshold). */
  softMask?: boolean
  maskThreshold?: number
}

/** Convert a bitmap + params into SVG. Pure; safe to call from a worker. */
export function renderHalftone(
  bitmap: ImportBitmap,
  rawParams: unknown,
  opts: RenderHalftoneOptions = {},
): HalftoneResult {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now()
  const params = normalizeHalftoneParams(rawParams)
  const built = buildHalftonePrimitives(bitmap, params, opts.budget ?? EXPORT_MARK_BUDGET)
  const scene: HalftoneScene = {
    width: params.outputWidth,
    height: params.outputHeight,
    background: params.includeBackground ? params.background : null,
    primitives: built.primitives,
  }
  const multiInk = params.colorMode === 'duotone' || params.colorMode === 'cmyk'
  const group = opts.groupPlates ?? multiInk
  const svg = sceneToSvg(scene, group)
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now()
  return {
    svg,
    scene,
    stats: {
      marks: built.primitives.length,
      sampleW: built.sampleW,
      sampleH: built.sampleH,
      ms: Math.max(0, Math.round(t1 - t0)),
    },
  }
}

function buildHalftonePrimitives(
  bitmap: ImportBitmap,
  params: HalftoneParams,
  budget: number,
): { primitives: HalftonePrimitive[]; sampleW: number; sampleH: number } {
  const baseField = buildToneField(bitmap, params)
  const plates = resolvePlates(params)
  const perPlate = Math.max(100, Math.floor(budget / plates.length))
  const primitives: HalftonePrimitive[] = []
  for (const plate of plates) {
    const plateParams: HalftoneParams = { ...params, angle: plate.angle, ink: plate.ink }
    const field = scaleField(baseField, plateInkScale(plate.weight))
    let marks = buildPlatePrimitives(field, plateParams, plate.ink, perPlate)
    if (plateParams.merge > 0 && plateParams.grid !== 'line' && plateParams.grid !== 'ring') {
      marks = applyMetaballMerge(marks, plateParams)
    }
    primitives.push(...marks)
  }
  return { primitives, sampleW: baseField.width, sampleH: baseField.height }
}

/**
 * Render every visible layer, clip by its mask, composite bottom→top into one SVG. Canvas size /
 * background come from the first visible layer (fallback: first layer / defaults).
 */
export function renderHalftoneLayers(
  bitmap: ImportBitmap,
  rawLayers: unknown,
  opts: RenderHalftoneLayerOptions = {},
): HalftoneResult {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now()
  const seedParams = normalizeHalftoneParams(
    Array.isArray(rawLayers) && rawLayers[0] && typeof rawLayers[0] === 'object'
      ? (rawLayers[0] as { params?: unknown })['params']
      : null,
  )
  const layers = normalizeHalftoneLayers(rawLayers, seedParams)
  const visible = layers.filter((l) => l.visible)
  const lead = visible[0] ?? layers[0]!
  const w = lead.params.outputWidth
  const h = lead.params.outputHeight
  const budget = opts.budget ?? EXPORT_MARK_BUDGET
  const perLayer = Math.max(100, Math.floor(budget / Math.max(1, visible.length)))
  const primitives: HalftonePrimitive[] = []
  let sampleW = 0
  let sampleH = 0

  for (const layer of visible) {
    const layerParams = normalizeHalftoneParams({
      ...layer.params,
      outputWidth: w,
      outputHeight: h,
    })
    const built = buildHalftonePrimitives(bitmap, layerParams, perLayer)
    sampleW = Math.max(sampleW, built.sampleW)
    sampleH = Math.max(sampleH, built.sampleH)
    const clipped = clipPrimitivesByMask(built.primitives, layer.mask, {
      threshold: opts.maskThreshold ?? 0.5,
      soft: opts.softMask === true,
    })
    primitives.push(...clipped)
  }

  const bgLayer = visible.find((l) => l.params.includeBackground) ?? lead
  const scene: HalftoneScene = {
    width: w,
    height: h,
    background: bgLayer.params.includeBackground ? bgLayer.params.background : null,
    primitives,
  }
  const svg = sceneToSvg(scene, false)
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now()
  return {
    svg,
    scene,
    stats: {
      marks: primitives.length,
      sampleW,
      sampleH,
      ms: Math.max(0, Math.round(t1 - t0)),
    },
  }
}
