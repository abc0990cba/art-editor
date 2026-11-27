import { BOARD } from './geometry.ts'
import type { GridParams } from './grid-params.ts'
import { defaultsForGrid, GRIDS, paramsForGrid } from './grids.ts'
import { arrangementFor, makeLayer, type ArrangementLayer } from './overlay.ts'
import { upsertRecipes } from './recipe-registry.util.ts'
import { parseGridRecipe, type GridRecipe } from './recipe.ts'

/** A named bookmark of a library grid + params (user construction variant). */
export interface UserArrangementGrid {
  id: string
  name: string
  baseId: string
  params: GridParams
}

/** Spec stored on Doc when docKind === 'arrangement'. */
export interface ArrangementSpec {
  /** Grid shown on the sheet. */
  gridId: string
  /** Param overrides for the visible grid. */
  params: GridParams
  /** Grids whose guides cut the drawing; cells address pieces of this overlay. */
  basis: ArrangementLayer[]
  /** User-saved construction variants (appear in the library picker). */
  userGrids?: UserArrangementGrid[]
  /**
   * Recipe snapshots for custom grids used by this doc — travel with the project so a shared file
   * still rebuilds faces without the author's IndexedDB library.
   */
  recipes?: GridRecipe[]
}

export const DEFAULT_ARRANGEMENT_GRID = 'circles-in-squares'

export function visibleLayer(spec: ArrangementSpec): ArrangementLayer {
  return makeLayer(spec.gridId, spec.params)
}

export function defaultArrangementSpec(gridId = DEFAULT_ARRANGEMENT_GRID): ArrangementSpec {
  const params = defaultsForGrid(gridId)
  const layer = makeLayer(gridId, params)
  return { gridId, params, basis: [layer] }
}

/** Logical board size in document units (matches Gridmark BOARD). */
export function arrangementExtent(): { width: number; height: number } {
  return { width: BOARD, height: BOARD }
}

/** Face count for the current basis — used as the paint buffer length (1×N). */
export function arrangementBufferDims(spec: ArrangementSpec): {
  cols: number
  rows: number
  paintCount: number
} {
  const faces = arrangementFor(spec.basis).faces.length
  return { cols: Math.max(1, faces), rows: 1, paintCount: Math.max(1, faces) }
}

function parseParams(raw: unknown): GridParams {
  if (!raw || typeof raw !== 'object') return {}
  const out: GridParams = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
  }
  return out
}

function knownGridId(id: string): boolean {
  return GRIDS.some((g) => g.id === id) || id.startsWith('recipe:')
}

function parseLayer(raw: unknown, fallbackId: string): ArrangementLayer | null {
  if (typeof raw === 'string') {
    if (!knownGridId(raw)) return null
    return makeLayer(raw, defaultsForGrid(raw))
  }
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = typeof o['id'] === 'string' ? o['id'] : fallbackId
  if (!knownGridId(id)) return null
  return makeLayer(id, paramsForGrid(id, parseParams(o['params'])))
}

function parseUserGrids(raw: unknown): UserArrangementGrid[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: UserArrangementGrid[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const id = typeof o['id'] === 'string' ? o['id'] : ''
    const name = typeof o['name'] === 'string' ? o['name'] : ''
    const baseId = typeof o['baseId'] === 'string' ? o['baseId'] : ''
    if (!id || !name || !knownGridId(baseId)) continue
    out.push({
      id,
      name,
      baseId,
      params: paramsForGrid(baseId, parseParams(o['params'])),
    })
  }
  return out.length > 0 ? out : undefined
}

export function parseArrangementSpec(raw: unknown): ArrangementSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const recipesRaw = o['recipes']
  const recipes = Array.isArray(recipesRaw)
    ? recipesRaw.map(parseGridRecipe).filter((r): r is GridRecipe => r != null)
    : undefined
  // register embedded recipes before id/params/basis resolve against custom ids
  if (recipes && recipes.length > 0) upsertRecipes(recipes)
  const gridId = typeof o['gridId'] === 'string' ? o['gridId'] : DEFAULT_ARRANGEMENT_GRID
  const safeGrid = knownGridId(gridId) ? gridId : DEFAULT_ARRANGEMENT_GRID
  const params = paramsForGrid(safeGrid, parseParams(o['params']))
  const basisRaw = o['basis']
  const basis: ArrangementLayer[] = []
  if (Array.isArray(basisRaw)) {
    for (const entry of basisRaw) {
      const layer = parseLayer(entry, safeGrid)
      if (layer) basis.push(layer)
    }
  }
  if (basis.length === 0) basis.push(makeLayer(safeGrid, params))
  const userGrids = parseUserGrids(o['userGrids'])
  return {
    gridId: safeGrid,
    params,
    basis,
    ...(userGrids ? { userGrids } : {}),
    ...(recipes && recipes.length > 0 ? { recipes } : {}),
  }
}
