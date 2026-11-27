/**
 * Declarative construction-grid recipes: JSON-serialisable layer stacks that compile to the same
 * guide primitives as hand-written GridDef.build functions. Enables UI authoring, IndexedDB
 * libraries, bundled packs, and per-doc snapshots without shipping new TypeScript.
 */
import { cellFillPrimitives, type CellFillShape } from './cell-fills.ts'
import { BOARD, type Primitive } from './geometry.ts'
import { defaultParams, resolveParams, type GridParamDef, type GridParams } from './grid-params.ts'
import {
  parallels,
  rings,
  squares,
  through,
  trackCellFills,
  trackSquares,
  type GridDef,
  type GridFamily,
} from './grids.ts'
import {
  TONE_CIRCLES_IN_SQUARES,
  TONE_LINES,
  TONE_LINES_CIRCLES,
  TONE_SPOKES_RINGS,
  type GuideToneChannel,
} from './guide-tones.ts'

export const RECIPE_ID_PREFIX = 'recipe:'

/** One guide-producing layer; params are read from the resolved recipe knobs. */
export type RecipeOp =
  | { op: 'orthoTracks' }
  | { op: 'cellFills' }
  | { op: 'squares' }
  | { op: 'parallels'; angle: number }
  | { op: 'spokes'; count?: number }
  | { op: 'rings'; cx?: number; cy?: number }

export interface GridRecipe {
  version: 1
  id: string
  name: string
  family: GridFamily
  hint: string
  params: GridParamDef[]
  layers: RecipeOp[]
}

export interface GridRecipePack {
  version: 1
  name: string
  grids: GridRecipe[]
}

const S = BOARD
const C = S / 2

export function isRecipeGridId(id: string): boolean {
  return id.startsWith(RECIPE_ID_PREFIX)
}

export function newRecipeId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return `${RECIPE_ID_PREFIX}${crypto.randomUUID()}`
    }
  } catch {
    /* fall through */
  }
  return `${RECIPE_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function num(p: GridParams, key: string, fallback: number): number {
  const v = p[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function orthoTrackGuides(p: GridParams): Primitive[] {
  if (num(p, 'alt', 0) >= 0.5) return trackSquares(num(p, 'wide', 20), num(p, 'gutter', 8))
  return squares(num(p, 'step', 15))
}

function cellFillGuides(p: GridParams): Primitive[] {
  const wapple = Math.round(num(p, 'cornerStyle', 0)) >= 1 || Math.round(num(p, 'shape', 0)) >= 2
  const fillShape: CellFillShape = wapple ? 2 : 1
  const inner = num(p, 'inner', 0.85)
  const innerNarrow = num(p, 'innerNarrow', inner)
  const round = num(p, 'round', 0)
  const roundNarrow = num(p, 'roundNarrow', round)
  const corner = num(p, 'corner', 8)
  const cornerNarrow = num(p, 'cornerNarrow', 3)
  if (num(p, 'alt', 0) >= 0.5) {
    return trackCellFills({
      wide: num(p, 'wide', 24),
      gutter: num(p, 'gutter', 10),
      shape: fillShape,
      inner,
      innerNarrow,
      round,
      roundNarrow,
      corner,
      cornerNarrow,
    })
  }
  const cell = num(p, 'step', 20)
  const out: Primitive[] = []
  for (let y = 0; y < S - 1e-6; y += cell) {
    for (let x = 0; x < S - 1e-6; x += cell) {
      const w = Math.min(cell, S - x)
      const h = Math.min(cell, S - y)
      if (w < 1 || h < 1) continue
      out.push(
        ...cellFillPrimitives({
          x,
          y,
          w,
          h,
          shape: fillShape,
          inner,
          round,
          corner,
        }),
      )
    }
  }
  return out
}

/** Compile recipe layers against resolved params into guide primitives. */
export function buildRecipePrimitives(recipe: GridRecipe, params: GridParams): Primitive[] {
  const p = resolveParams(recipe.params, params)
  const out: Primitive[] = []
  for (const layer of recipe.layers) {
    switch (layer.op) {
      case 'orthoTracks':
        out.push(...orthoTrackGuides(p))
        break
      case 'squares':
        out.push(...squares(num(p, 'step', 15)))
        break
      case 'cellFills':
        out.push(...cellFillGuides(p))
        break
      case 'parallels':
        out.push(...parallels(layer.angle, Math.max(2, num(p, 'step', 15))))
        break
      case 'spokes': {
        const count = Math.max(2, Math.round(layer.count ?? num(p, 'spokes', 12)))
        const deg = 180 / count
        for (let k = 0; k < count; k++) out.push(through(C, C, k * deg))
        break
      }
      case 'rings': {
        const step = num(p, 'ringStep', num(p, 'step', 15))
        const count = Math.max(1, Math.round(num(p, 'count', 8)))
        const cx = layer.cx ?? C
        const cy = layer.cy ?? C
        out.push(...rings(cx, cy, step, count))
        break
      }
      default:
        break
    }
  }
  return out
}

function tonesForLayers(layers: readonly RecipeOp[]): readonly GuideToneChannel[] {
  const ops = new Set(layers.map((l) => l.op))
  if (ops.has('cellFills') && (ops.has('orthoTracks') || ops.has('squares'))) {
    return TONE_CIRCLES_IN_SQUARES
  }
  if (ops.has('spokes') && ops.has('rings')) return TONE_SPOKES_RINGS
  if (ops.has('rings') || ops.has('cellFills')) return TONE_LINES_CIRCLES
  return TONE_LINES
}

/** Turn a recipe into a library GridDef (build closes over the recipe). */
export function gridDefFromRecipe(recipe: GridRecipe): GridDef {
  return {
    id: recipe.id,
    name: recipe.name,
    family: recipe.family,
    hint: recipe.hint,
    params: recipe.params,
    guideTones: tonesForLayers(recipe.layers),
    build: (p) => buildRecipePrimitives(recipe, p),
  }
}

/** Starter recipes users can clone in the UI (tracks, fills, radial). */
export function recipeTemplates(): GridRecipe[] {
  const tracksFills: GridRecipe = {
    version: 1,
    id: `${RECIPE_ID_PREFIX}template-tracks-fills`,
    name: 'Tracks + cell fills',
    family: 'round',
    hint: 'Wide/narrow tracks with inner squares and corner circles — like Circles in squares.',
    params: [
      { id: 'alt', labelKey: 'arrangement.param.alt', min: 0, max: 1, step: 1, default: 1 },
      { id: 'step', labelKey: 'arrangement.param.step', min: 5, max: 80, step: 1, default: 20 },
      { id: 'wide', labelKey: 'arrangement.param.wide', min: 4, max: 80, step: 1, default: 24 },
      { id: 'gutter', labelKey: 'arrangement.param.gutter', min: 2, max: 60, step: 1, default: 10 },
      {
        id: 'inner',
        labelKey: 'arrangement.param.inner',
        min: 0,
        max: 1,
        step: 0.01,
        default: 0.85,
      },
      {
        id: 'innerNarrow',
        labelKey: 'arrangement.param.innerNarrow',
        min: 0,
        max: 1,
        step: 0.01,
        default: 0.85,
      },
      { id: 'round', labelKey: 'arrangement.param.round', min: 0, max: 80, step: 0.5, default: 0 },
      {
        id: 'roundNarrow',
        labelKey: 'arrangement.param.roundNarrow',
        min: 0,
        max: 80,
        step: 0.5,
        default: 0,
      },
      {
        id: 'cornerStyle',
        labelKey: 'arrangement.param.cornerStyle',
        min: 0,
        max: 1,
        step: 1,
        default: 0,
      },
      {
        id: 'corner',
        labelKey: 'arrangement.param.corner',
        min: 0,
        max: 80,
        step: 0.5,
        default: 8,
      },
      {
        id: 'cornerNarrow',
        labelKey: 'arrangement.param.cornerNarrow',
        min: 0,
        max: 80,
        step: 0.5,
        default: 3,
      },
    ],
    layers: [{ op: 'orthoTracks' }, { op: 'cellFills' }],
  }
  const dial: GridRecipe = {
    version: 1,
    id: `${RECIPE_ID_PREFIX}template-dial`,
    name: 'Dial',
    family: 'radial',
    hint: 'Spokes and concentric rings from the board centre.',
    params: [
      { id: 'spokes', labelKey: 'arrangement.param.spokes', min: 2, max: 36, step: 1, default: 12 },
      {
        id: 'ringStep',
        labelKey: 'arrangement.param.ringStep',
        min: 4,
        max: 80,
        step: 1,
        default: 15,
      },
      { id: 'count', labelKey: 'arrangement.param.count', min: 1, max: 24, step: 1, default: 8 },
    ],
    layers: [{ op: 'spokes' }, { op: 'rings' }],
  }
  const tracks: GridRecipe = {
    version: 1,
    id: `${RECIPE_ID_PREFIX}template-tracks`,
    name: 'Tracks only',
    family: 'straight',
    hint: 'Square lattice or alternating wide/gutter tracks.',
    params: [
      { id: 'alt', labelKey: 'arrangement.param.alt', min: 0, max: 1, step: 1, default: 0 },
      { id: 'step', labelKey: 'arrangement.param.step', min: 5, max: 80, step: 1, default: 15 },
      { id: 'wide', labelKey: 'arrangement.param.wide', min: 4, max: 80, step: 1, default: 20 },
      { id: 'gutter', labelKey: 'arrangement.param.gutter', min: 2, max: 60, step: 1, default: 8 },
    ],
    layers: [{ op: 'orthoTracks' }],
  }
  return [tracksFills, dial, tracks]
}

/** Clone a template into a fresh user recipe id/name. */
export function cloneRecipeTemplate(template: GridRecipe, name: string): GridRecipe {
  return {
    ...template,
    id: newRecipeId(),
    name: name.trim().slice(0, 48) || template.name,
    params: template.params.map((d) => ({ ...d })),
    layers: template.layers.map((l) => ({ ...l })),
  }
}

function parseParamDef(raw: unknown): GridParamDef | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = typeof o['id'] === 'string' ? o['id'] : ''
  const labelKey = typeof o['labelKey'] === 'string' ? o['labelKey'] : ''
  const min = typeof o['min'] === 'number' ? o['min'] : NaN
  const max = typeof o['max'] === 'number' ? o['max'] : NaN
  const step = typeof o['step'] === 'number' ? o['step'] : NaN
  const def = typeof o['default'] === 'number' ? o['default'] : NaN
  if (!id || !labelKey || ![min, max, step, def].every(Number.isFinite)) return null
  return { id, labelKey, min, max, step, default: def }
}

function parseOp(raw: unknown): RecipeOp | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const op = o['op']
  if (op === 'orthoTracks' || op === 'cellFills' || op === 'squares') return { op }
  if (op === 'parallels' && typeof o['angle'] === 'number') return { op, angle: o['angle'] }
  if (op === 'spokes') {
    return typeof o['count'] === 'number' ? { op, count: o['count'] } : { op }
  }
  if (op === 'rings') {
    const layer: RecipeOp = { op: 'rings' }
    if (typeof o['cx'] === 'number') (layer as { cx?: number }).cx = o['cx']
    if (typeof o['cy'] === 'number') (layer as { cy?: number }).cy = o['cy']
    return layer
  }
  return null
}

function parseRecipeParams(raw: unknown): GridParamDef[] {
  if (!Array.isArray(raw)) return []
  const params: GridParamDef[] = []
  for (const item of raw) {
    const d = parseParamDef(item)
    if (d) params.push(d)
  }
  return params
}

function parseRecipeLayers(raw: unknown): RecipeOp[] {
  if (!Array.isArray(raw)) return []
  const layers: RecipeOp[] = []
  for (const item of raw) {
    const layer = parseOp(item)
    if (layer) layers.push(layer)
  }
  return layers
}

function isGridFamily(v: unknown): v is GridFamily {
  return v === 'straight' || v === 'round' || v === 'radial'
}

/** Validate and normalise a recipe from JSON / IndexedDB / doc snapshot. */
export function parseGridRecipe(raw: unknown): GridRecipe | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o['version'] !== 1) return null
  const id = typeof o['id'] === 'string' ? o['id'] : ''
  const name = typeof o['name'] === 'string' ? o['name'] : ''
  const family = o['family']
  const hint = typeof o['hint'] === 'string' ? o['hint'] : ''
  // reject bare builtin ids (no namespace); require recipe: or other namespaced ids
  if (!id || !name || !isGridFamily(family)) return null
  if (!isRecipeGridId(id) && !id.includes(':')) return null
  const params = parseRecipeParams(o['params'])
  const layers = parseRecipeLayers(o['layers'])
  if (layers.length === 0) return null
  const safeId = isRecipeGridId(id) ? id : `${RECIPE_ID_PREFIX}${id}`
  return { version: 1, id: safeId, name: name.slice(0, 48), family, hint, params, layers }
}

export function parseGridRecipePack(raw: unknown): GridRecipePack | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o['version'] !== 1) return null
  const name = typeof o['name'] === 'string' ? o['name'] : 'Pack'
  const gridsRaw = o['grids']
  if (!Array.isArray(gridsRaw)) return null
  const grids: GridRecipe[] = []
  for (const item of gridsRaw) {
    const g = parseGridRecipe(item)
    if (g) grids.push(g)
  }
  if (grids.length === 0) return null
  return { version: 1, name, grids }
}

export function recipeDefaults(recipe: GridRecipe): GridParams {
  return defaultParams(recipe.params)
}

export function serializeRecipePack(pack: GridRecipePack): string {
  return `${JSON.stringify(pack, null, 2)}\n`
}
