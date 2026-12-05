import {
  normalizeHalftoneParams,
  type HalftoneParams,
  type HalftoneStats,
} from '../engine/halftone/index.ts'
import type { ImportBitmap } from '../engine/import/index.ts'
import { saveProject, type HalftoneProjectEntry } from '../storage/projects.ts'
import type { State } from './editor.store.ts'

export type HalftoneStatus = 'idle' | 'rendering' | 'error'

export interface HalftoneResult {
  svg: string
  stats: HalftoneStats
}

/** Runtime host of the open halftone project (outside undo history). */
export interface HalftoneSlice {
  halftoneSource: ImportBitmap | null
  halftoneSourceName: string
  halftoneParams: HalftoneParams
  halftoneResult: HalftoneResult | null
  halftoneStatus: HalftoneStatus
  halftoneError: string | null
  setHalftoneSource: (bitmap: ImportBitmap | null, name?: string) => void
  patchHalftoneParams: (patch: Partial<HalftoneParams>) => void
  applyHalftoneParams: (params: HalftoneParams) => void
  setHalftoneResult: (result: HalftoneResult | null) => void
  setHalftoneStatus: (status: HalftoneStatus, error?: string | null) => void
  loadHalftoneEntry: (entry: HalftoneProjectEntry) => void
}

interface SliceApi {
  set: (partial: Partial<State> | ((s: State) => Partial<State>)) => void
  get: () => State
}

const SAVE_THROTTLE_MS = 1500

export function createHalftoneSlice({ set, get }: SliceApi): HalftoneSlice {
  let lastSave = 0
  const saveSoon = (): void => {
    const now = Date.now()
    if (now - lastSave < SAVE_THROTTLE_MS) return
    lastSave = now
    void saveCurrent(get())
  }
  return {
    halftoneSource: null,
    halftoneSourceName: '',
    halftoneParams: normalizeHalftoneParams(null),
    halftoneResult: null,
    halftoneStatus: 'idle',
    halftoneError: null,

    setHalftoneSource: (bitmap, name = '') => {
      set({
        halftoneSource: bitmap,
        halftoneSourceName: name,
        halftoneResult: null,
        halftoneStatus: 'idle',
        halftoneError: null,
      })
      saveSoon()
    },
    patchHalftoneParams: (patch) => {
      set((s) => ({
        halftoneParams: normalizeHalftoneParams({ ...s.halftoneParams, ...patch }),
      }))
      saveSoon()
    },
    applyHalftoneParams: (params) => {
      set({ halftoneParams: normalizeHalftoneParams(params) })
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
      set({
        halftoneSource: src
          ? { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) }
          : null,
        halftoneSourceName: entry.sourceName,
        halftoneParams: normalizeHalftoneParams(entry.params),
        halftoneResult: entry.svg
          ? { svg: entry.svg, stats: (entry.stats as HalftoneStats) ?? emptyStats() }
          : null,
        halftoneStatus: 'idle',
        halftoneError: null,
      })
      lastSave = 0
      saveSoon()
    },
  }
}

function emptyStats(): HalftoneStats {
  return { marks: 0, sampleW: 0, sampleH: 0, ms: 0 }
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
    svg: s.halftoneResult?.svg ?? null,
    stats: s.halftoneResult?.stats ?? null,
    updatedAt: Date.now(),
  })
}
