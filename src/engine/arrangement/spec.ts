import { BOARD, clampBoardSize, DEFAULT_BOARD_SIZE } from './geometry.ts'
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

/**
 * One construction-grid type = one ink layer. Switching grids parks the live buffer here and
 * restores the target layer — never remeshes across types, never duplicates a type.
 */
export interface ArrangementGridLayer {
  /** Library / recipe grid id — unique key (at most one layer per type). */
  gridId: string
  name: string
  params: GridParams
  basis: ArrangementLayer[]
  /** Piece id → palette index (stringified). */
  cells: Record<number, string>
}

/** Spec stored on Doc when docKind === 'arrangement'. */
export interface ArrangementSpec {
  /** Grid shown on the sheet (active scene layer). */
  gridId: string
  /** Param overrides for the visible grid. */
  params: GridParams
  /**
   * Square project canvas in board units. Shared by every construction-grid layer — switching grid
   * types never changes this; resizing the project remeshes all layers onto the new plate.
   */
  boardSize: number
  /** Guides that cut the live paint buffer; cells address pieces of this overlay. */
  basis: ArrangementLayer[]
  /** Scene layer that owns the live buffer (face indices match this layer's basis only). */
  activeSceneLayerId?: number
  /** @deprecated Prefer scene layer `arrangement` bindings. Kept for load migration. */
  gridLayers?: ArrangementGridLayer[]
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

/** Resolved project plate size (clamped). */
export function boardSizeOf(spec: Pick<ArrangementSpec, 'boardSize'>): number {
  return clampBoardSize(spec.boardSize)
}

export function defaultArrangementSpec(
  gridId = DEFAULT_ARRANGEMENT_GRID,
  boardSize = DEFAULT_BOARD_SIZE,
): ArrangementSpec {
  const params = defaultsForGrid(gridId)
  const layer = makeLayer(gridId, params)
  return { gridId, params, boardSize: clampBoardSize(boardSize), basis: [layer] }
}

/** Logical board size in document units for the project plate. */
export function arrangementExtent(spec?: Pick<ArrangementSpec, 'boardSize'> | null): {
  width: number
  height: number
} {
  const n = spec ? boardSizeOf(spec) : DEFAULT_BOARD_SIZE
  return { width: n, height: n }
}

/** Face count for the current basis — used as the paint buffer length (1×N). */
export function arrangementBufferDims(spec: ArrangementSpec): {
  cols: number
  rows: number
  paintCount: number
} {
  const faces = arrangementFor(spec.basis, boardSizeOf(spec)).faces.length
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
  const gridLayers =
    parseGridLayers(o['gridLayers'], safeGrid) ?? migratePlatesToGridLayers(o['plates'], safeGrid)
  const rawSize = o['boardSize']
  const boardSize =
    typeof rawSize === 'number' && Number.isFinite(rawSize) ? clampBoardSize(rawSize) : BOARD
  return {
    gridId: safeGrid,
    params,
    boardSize,
    basis,
    ...(gridLayers ? { gridLayers } : {}),
    ...(userGrids ? { userGrids } : {}),
    ...(recipes && recipes.length > 0 ? { recipes } : {}),
  }
}

function parseSparseCells(raw: unknown): Record<number, string> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<number, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(k)
    if (!Number.isFinite(id) || id < 0) continue
    if (typeof v === 'string' && v) out[id] = v
    else if (typeof v === 'number' && v > 0) out[id] = String(v)
  }
  return out
}

function parseBasisList(raw: unknown, fallbackId: string): ArrangementLayer[] {
  const basis: ArrangementLayer[] = []
  if (!Array.isArray(raw)) return basis
  for (const entry of raw) {
    const layer = parseLayer(entry, fallbackId)
    if (layer) basis.push(layer)
  }
  return basis
}

function parseGridLayers(raw: unknown, fallbackId: string): ArrangementGridLayer[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const byId = new Map<string, ArrangementGridLayer>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const gridId = typeof o['gridId'] === 'string' ? o['gridId'] : ''
    if (!gridId || !knownGridId(gridId)) continue
    const basis = parseBasisList(o['basis'], gridId)
    const params = paramsForGrid(gridId, parseParams(o['params']))
    const layer: ArrangementGridLayer = {
      gridId,
      name: typeof o['name'] === 'string' ? o['name'].slice(0, 48) : gridId,
      params,
      basis: basis.length > 0 ? basis : [makeLayer(gridId, params)],
      cells: parseSparseCells(o['cells']),
    }
    byId.set(gridId, layer)
  }
  if (byId.size === 0) return undefined
  // ensure fallback id does not force an empty entry
  void fallbackId
  return [...byId.values()]
}

/** Legacy `plates[]` (pre–one-layer-per-type) → unique gridLayers keyed by basis grid id. */
function migratePlatesToGridLayers(
  raw: unknown,
  fallbackId: string,
): ArrangementGridLayer[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const byId = new Map<string, ArrangementGridLayer>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const basis = parseBasisList(o['basis'], fallbackId)
    if (basis.length === 0) continue
    const gridId = basis[0]!.id
    const params = basis[0]!.params
    const cells = parseSparseCells(o['cells'])
    byId.set(gridId, {
      gridId,
      name: typeof o['name'] === 'string' ? o['name'].slice(0, 48) : gridId,
      params,
      basis,
      cells,
    })
  }
  return byId.size > 0 ? [...byId.values()] : undefined
}
