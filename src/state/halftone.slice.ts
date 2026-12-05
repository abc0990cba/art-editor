import {
  defaultHalftoneLayers,
  ensureLayerMask,
  layerToTransferable,
  normalizeHalftoneLayers,
  normalizeHalftoneParams,
  type HalftoneLayer,
  type HalftoneParams,
  type HalftoneStats,
  type MaskDrawMode,
} from '../engine/halftone/index.ts'
import type { ImportBitmap } from '../engine/import/index.ts'
import { saveProject, type HalftoneProjectEntry } from '../storage/projects.ts'
import type { State } from './editor.store.ts'
import {
  buildHalftoneLayerActions,
  buildHalftoneMaskActions,
  buildHalftoneRegionActions,
} from './halftone-layer.actions.ts'

export type HalftoneStatus = 'idle' | 'rendering' | 'error'
export type HalftoneMaskTool = 'rect' | 'ellipse' | 'lasso' | 'polygon'
/** Guided region workflow: draw on the preview to cut a new style layer. */
export type HalftoneGuideMode = 'idle' | 'draw-region'

export type HalftoneMaskShape =
  | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'ellipse'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'polygon'; points: [number, number][] }

export interface HalftoneResult {
  svg: string
  stats: HalftoneStats
}

/** Runtime host of the open halftone project (outside undo history). */
export interface HalftoneSlice {
  halftoneSource: ImportBitmap | null
  halftoneSourceName: string
  halftoneParams: HalftoneParams
  halftoneLayers: HalftoneLayer[]
  halftoneActiveLayerId: string
  halftoneMaskTool: HalftoneMaskTool
  halftoneMaskMode: MaskDrawMode
  halftoneMaskEditing: boolean
  halftoneGuideMode: HalftoneGuideMode
  halftoneResult: HalftoneResult | null
  halftoneStatus: HalftoneStatus
  halftoneError: string | null
  setHalftoneSource: (bitmap: ImportBitmap | null, name?: string) => void
  patchHalftoneParams: (patch: Partial<HalftoneParams>) => void
  applyHalftoneParams: (params: HalftoneParams) => void
  setHalftoneResult: (result: HalftoneResult | null) => void
  setHalftoneStatus: (status: HalftoneStatus, error?: string | null) => void
  loadHalftoneEntry: (entry: HalftoneProjectEntry) => void
  setHalftoneActiveLayer: (id: string) => void
  addHalftoneLayer: (name?: string) => void
  removeHalftoneLayer: (id: string) => void
  duplicateHalftoneLayer: (id: string) => void
  patchHalftoneLayerMeta: (
    id: string,
    patch: Partial<Pick<HalftoneLayer, 'name' | 'visible' | 'locked'>>,
  ) => void
  setHalftoneMaskEditing: (on: boolean) => void
  setHalftoneMaskTool: (tool: HalftoneMaskTool) => void
  setHalftoneMaskMode: (mode: MaskDrawMode) => void
  applyHalftoneMaskShape: (shape: HalftoneMaskShape) => void
  clearHalftoneActiveMask: () => void
  invertHalftoneActiveMask: () => void
  fillHalftoneActiveMask: () => void
  maskRestAsNewLayer: () => void
  beginDrawRegion: () => void
  cancelDrawRegion: () => void
  splitRegionAsNewLayer: (shape: HalftoneMaskShape) => void
  splitVerticalStrips: (count: 2 | 3) => void
}

interface SliceApi {
  set: (partial: Partial<State> | ((s: State) => Partial<State>)) => void
  get: () => State
}

const SAVE_THROTTLE_MS = 1500

function withActiveParams(
  layers: HalftoneLayer[],
  activeId: string,
  params: HalftoneParams,
): HalftoneLayer[] {
  return layers.map((l) => (l.id === activeId ? { ...l, params } : l))
}

function emptyStats(): HalftoneStats {
  return { marks: 0, sampleW: 0, sampleH: 0, ms: 0 }
}

export function createHalftoneSlice({ set, get }: SliceApi): HalftoneSlice {
  let lastSave = 0
  const saveSoon = (): void => {
    const now = Date.now()
    if (now - lastSave < SAVE_THROTTLE_MS) return
    lastSave = now
    void saveCurrent(get())
  }

  const initialParams = normalizeHalftoneParams(null)
  const initialLayers = defaultHalftoneLayers(initialParams)

  return {
    halftoneSource: null,
    halftoneSourceName: '',
    halftoneParams: initialParams,
    halftoneLayers: initialLayers,
    halftoneActiveLayerId: initialLayers[0]!.id,
    halftoneMaskTool: 'lasso',
    halftoneMaskMode: 'replace',
    halftoneMaskEditing: false,
    halftoneGuideMode: 'idle',
    halftoneResult: null,
    halftoneStatus: 'idle',
    halftoneError: null,

    setHalftoneSource: (bitmap, name = '') => {
      const layers = defaultHalftoneLayers(get().halftoneParams)
      set({
        halftoneSource: bitmap,
        halftoneSourceName: name,
        halftoneLayers: layers,
        halftoneActiveLayerId: layers[0]!.id,
        halftoneMaskEditing: false,
        halftoneGuideMode: 'idle',
        halftoneResult: null,
        halftoneStatus: 'idle',
        halftoneError: null,
      })
      saveSoon()
    },
    patchHalftoneParams: (patch) => {
      set((s) => {
        const params = normalizeHalftoneParams({ ...s.halftoneParams, ...patch })
        let layers = withActiveParams(s.halftoneLayers, s.halftoneActiveLayerId, params)
        const sizeChanged =
          params.outputWidth !== s.halftoneParams.outputWidth ||
          params.outputHeight !== s.halftoneParams.outputHeight
        if (sizeChanged) {
          layers = layers.map((l) => ({
            ...l,
            params:
              l.id === s.halftoneActiveLayerId
                ? params
                : {
                    ...l.params,
                    outputWidth: params.outputWidth,
                    outputHeight: params.outputHeight,
                  },
            mask: l.mask ? ensureLayerMask(l, params.outputWidth, params.outputHeight) : null,
          }))
        }
        return { halftoneParams: params, halftoneLayers: layers }
      })
      saveSoon()
    },
    applyHalftoneParams: (params) => {
      const next = normalizeHalftoneParams(params)
      set((s) => {
        let layers = withActiveParams(s.halftoneLayers, s.halftoneActiveLayerId, next)
        layers = layers.map((l) => ({
          ...l,
          params:
            l.id === s.halftoneActiveLayerId
              ? next
              : {
                  ...l.params,
                  outputWidth: next.outputWidth,
                  outputHeight: next.outputHeight,
                },
          mask: l.mask ? ensureLayerMask(l, next.outputWidth, next.outputHeight) : null,
        }))
        return { halftoneParams: next, halftoneLayers: layers }
      })
      saveSoon()
    },
    setHalftoneResult: (result) => {
      set({ halftoneResult: result, halftoneStatus: 'idle' })
      saveSoon()
    },
    setHalftoneStatus: (status, error = null) => {
      set({
        halftoneStatus: status,
        halftoneError: status === 'error' ? (error ?? 'error') : null,
      })
    },
    loadHalftoneEntry: (entry) => {
      const src = entry.source
      const seed = normalizeHalftoneParams(entry.params)
      const layers = normalizeHalftoneLayers(entry.layers, seed)
      const active = layers[0]!
      const params = active.params
      const activeId = active.id
      set({
        halftoneSource: src
          ? { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) }
          : null,
        halftoneSourceName: entry.sourceName,
        halftoneParams: params,
        halftoneLayers: layers,
        halftoneActiveLayerId: activeId,
        halftoneGuideMode: 'idle',
        halftoneMaskEditing: false,
        halftoneResult: entry.svg
          ? { svg: entry.svg, stats: (entry.stats as HalftoneStats) ?? emptyStats() }
          : null,
        halftoneStatus: 'idle',
        halftoneError: null,
      })
      lastSave = 0
      saveSoon()
    },
    ...buildHalftoneLayerActions(set, saveSoon),
    ...buildHalftoneRegionActions(set, saveSoon),
    ...buildHalftoneMaskActions(set, saveSoon),
  }
}

async function saveCurrent(s: State): Promise<void> {
  const entry = s.boundEntry
  if (!entry || entry.kind !== 'halftone') return
  const src = s.halftoneSource
  await saveProject({
    ...entry,
    source: src
      ? { width: src.width, height: src.height, data: src.data.slice().buffer as ArrayBuffer }
      : null,
    sourceName: s.halftoneSourceName,
    params: s.halftoneParams,
    layers: s.halftoneLayers.map(layerToTransferable),
    svg: s.halftoneResult?.svg ?? null,
    stats: s.halftoneResult?.stats ?? null,
    updatedAt: Date.now(),
  })
}
