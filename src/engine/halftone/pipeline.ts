/** Full raster → HalftoneScene → SVG entry point. */

import type { ImportBitmap } from '../import/index.ts'
import { EXPORT_MARK_BUDGET } from './bounds.ts'
import { buildLattice } from './grid.ts'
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

/** Convert a bitmap + params into SVG. Pure; safe to call from a worker. */
export function renderHalftone(
  bitmap: ImportBitmap,
  rawParams: unknown,
  opts: RenderHalftoneOptions = {},
): HalftoneResult {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now()
  const params = normalizeHalftoneParams(rawParams)
  const budget = opts.budget ?? EXPORT_MARK_BUDGET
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

  const scene: HalftoneScene = {
    width: params.outputWidth,
    height: params.outputHeight,
    background: params.includeBackground ? params.background : null,
    primitives,
  }
  const multiInk = params.colorMode === 'duotone' || params.colorMode === 'cmyk'
  const group = opts.groupPlates ?? multiInk
  const svg = sceneToSvg(scene, group)
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now()
  return {
    svg,
    scene,
    stats: {
      marks: primitives.length,
      sampleW: baseField.width,
      sampleH: baseField.height,
      ms: Math.max(0, Math.round(t1 - t0)),
    },
  }
}
