import {
  cloneMask,
  createEmptyMask,
  createFullMask,
  createHalftoneLayer,
  ensureLayerMask,
  fillMaskEllipse,
  fillMaskPolygon,
  fillMaskRect,
  invertMask,
  subtractMask,
  type HalftoneLayer,
  type HalftoneMask,
  type HalftoneParams,
  type MaskDrawMode,
} from '../engine/halftone/index.ts'
import type { State } from './editor.store.ts'
import type { HalftoneMaskShape, HalftoneMaskTool, HalftoneSlice } from './halftone.slice.ts'

type SetFn = (partial: Partial<State> | ((s: State) => Partial<State>)) => void

function pickActive(layers: HalftoneLayer[], id: string): HalftoneLayer {
  return layers.find((l) => l.id === id) ?? layers[0]!
}

function canvasWH(params: HalftoneParams): { w: number; h: number } {
  return { w: params.outputWidth, h: params.outputHeight }
}

function paintShape(mask: HalftoneMask, shape: HalftoneMaskShape, mode: MaskDrawMode): void {
  if (shape.kind === 'rect') fillMaskRect(mask, shape, mode)
  else if (shape.kind === 'ellipse') fillMaskEllipse(mask, shape, mode)
  else fillMaskPolygon(mask, shape.points, mode)
}

/** Punch `cut` out of every unlocked layer so regions stay exclusive. */
function punchFromLayers(
  layers: HalftoneLayer[],
  cut: HalftoneMask,
  w: number,
  h: number,
): HalftoneLayer[] {
  return layers.map((l) => {
    if (l.locked) return l
    const mask = cloneMask(ensureLayerMask(l, w, h))
    subtractMask(mask, cut)
    return { ...l, mask }
  })
}

/** Layer stack CRUD + active-layer selection. */
export function buildHalftoneLayerActions(
  set: SetFn,
  saveSoon: () => void,
): Pick<
  HalftoneSlice,
  | 'setHalftoneActiveLayer'
  | 'addHalftoneLayer'
  | 'removeHalftoneLayer'
  | 'duplicateHalftoneLayer'
  | 'patchHalftoneLayerMeta'
> {
  return {
    setHalftoneActiveLayer: (id) => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, id)
        return {
          halftoneActiveLayerId: layer.id,
          halftoneParams: layer.params,
          halftoneGuideMode: 'idle',
          // Show this layer's mask tint so the active region is obvious.
          halftoneMaskEditing: true,
        }
      })
    },
    addHalftoneLayer: (name) => {
      set((s) => {
        const { w, h } = canvasWH(s.halftoneParams)
        const layer = createHalftoneLayer(s.halftoneParams, {
          name: name ?? `Layer ${s.halftoneLayers.length + 1}`,
          mask: createEmptyMask(w, h),
        })
        return {
          halftoneLayers: [...s.halftoneLayers, layer],
          halftoneActiveLayerId: layer.id,
          halftoneParams: layer.params,
          halftoneMaskEditing: true,
          halftoneGuideMode: 'idle',
        }
      })
      saveSoon()
    },
    removeHalftoneLayer: (id) => {
      set((s) => {
        if (s.halftoneLayers.length <= 1) return {}
        const layers = s.halftoneLayers.filter((l) => l.id !== id)
        if (layers.length === s.halftoneLayers.length) return {}
        const active = pickActive(
          layers,
          s.halftoneActiveLayerId === id ? layers[0]!.id : s.halftoneActiveLayerId,
        )
        return {
          halftoneLayers: layers,
          halftoneActiveLayerId: active.id,
          halftoneParams: active.params,
          halftoneGuideMode: 'idle',
        }
      })
      saveSoon()
    },
    duplicateHalftoneLayer: (id) => {
      set((s) => {
        const src = s.halftoneLayers.find((l) => l.id === id)
        if (!src) return {}
        const copy = createHalftoneLayer(src.params, {
          name: `${src.name} copy`,
          mask: src.mask
            ? { width: src.mask.width, height: src.mask.height, data: src.mask.data.slice() }
            : null,
        })
        const idx = s.halftoneLayers.findIndex((l) => l.id === id)
        const layers = [...s.halftoneLayers]
        layers.splice(idx + 1, 0, copy)
        return {
          halftoneLayers: layers,
          halftoneActiveLayerId: copy.id,
          halftoneParams: copy.params,
        }
      })
      saveSoon()
    },
    patchHalftoneLayerMeta: (id, patch) => {
      set((s) => ({
        halftoneLayers: s.halftoneLayers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }))
      saveSoon()
    },
  }
}

/** Guided region draw / exclusive split helpers. */
export function buildHalftoneRegionActions(
  set: SetFn,
  saveSoon: () => void,
): Pick<
  HalftoneSlice,
  'beginDrawRegion' | 'cancelDrawRegion' | 'splitRegionAsNewLayer' | 'splitVerticalStrips'
> {
  return {
    beginDrawRegion: () => {
      set({
        halftoneGuideMode: 'draw-region',
        halftoneMaskEditing: true,
        halftoneMaskTool: 'lasso',
        halftoneMaskMode: 'replace',
      })
    },
    cancelDrawRegion: () => {
      set({ halftoneGuideMode: 'idle', halftoneMaskEditing: true })
    },
    splitRegionAsNewLayer: (shape) => {
      set((s) => {
        const base = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        if (base.locked) return { halftoneGuideMode: 'idle' }
        const { w, h } = canvasWH(base.params)
        const regionMask = createEmptyMask(w, h)
        paintShape(regionMask, shape, 'replace')

        // Punch the new region out of every unlocked layer — regions stay exclusive.
        const punched = punchFromLayers(s.halftoneLayers, regionMask, w, h)
        const regionLayer = createHalftoneLayer(base.params, {
          name: `Region ${s.halftoneLayers.length + 1}`,
          mask: regionMask,
        })
        return {
          halftoneLayers: [...punched, regionLayer],
          halftoneActiveLayerId: regionLayer.id,
          halftoneParams: regionLayer.params,
          halftoneGuideMode: 'idle',
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
    splitVerticalStrips: (count) => {
      set((s) => {
        const base = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        const { w, h } = canvasWH(base.params)
        const stripW = w / count
        const layers: HalftoneLayer[] = []
        for (let i = 0; i < count; i++) {
          const mask = createEmptyMask(w, h)
          // fillMaskRect uses inclusive pixel bounds — end just before the next strip.
          const x0 = Math.round(i * stripW)
          const x1Ex = i === count - 1 ? w : Math.round((i + 1) * stripW)
          const x1 = Math.max(x0, x1Ex - 1)
          fillMaskRect(mask, { x0, y0: 0, x1, y1: h - 1 }, 'replace')
          layers.push(
            createHalftoneLayer(base.params, {
              name: `Strip ${i + 1}`,
              mask,
            }),
          )
        }
        const active = layers[0]!
        return {
          halftoneLayers: layers,
          halftoneActiveLayerId: active.id,
          halftoneParams: active.params,
          halftoneGuideMode: 'idle',
          halftoneMaskEditing: false,
        }
      })
      saveSoon()
    },
  }
}

/** Mask draw / clear / invert / fill / rest-as-layer. */
export function buildHalftoneMaskActions(
  set: SetFn,
  saveSoon: () => void,
): Pick<
  HalftoneSlice,
  | 'setHalftoneMaskEditing'
  | 'setHalftoneMaskTool'
  | 'setHalftoneMaskMode'
  | 'applyHalftoneMaskShape'
  | 'clearHalftoneActiveMask'
  | 'invertHalftoneActiveMask'
  | 'fillHalftoneActiveMask'
  | 'maskRestAsNewLayer'
> {
  return {
    setHalftoneMaskEditing: (on) => {
      set({ halftoneMaskEditing: on })
    },
    setHalftoneMaskTool: (tool: HalftoneMaskTool) => {
      set({ halftoneMaskTool: tool, halftoneMaskEditing: true })
    },
    setHalftoneMaskMode: (mode: MaskDrawMode) => {
      set({ halftoneMaskMode: mode, halftoneMaskEditing: true })
    },
    applyHalftoneMaskShape: (shape) => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        if (layer.locked) return {}
        const { w, h } = canvasWH(layer.params)
        const mask = cloneMask(ensureLayerMask(layer, w, h))
        paintShape(mask, shape, s.halftoneMaskMode)
        return {
          halftoneLayers: s.halftoneLayers.map((l) => (l.id === layer.id ? { ...l, mask } : l)),
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
    clearHalftoneActiveMask: () => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        if (layer.locked) return {}
        const { w, h } = canvasWH(layer.params)
        return {
          halftoneLayers: s.halftoneLayers.map((l) =>
            l.id === layer.id ? { ...l, mask: createEmptyMask(w, h) } : l,
          ),
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
    invertHalftoneActiveMask: () => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        if (layer.locked) return {}
        const { w, h } = canvasWH(layer.params)
        const mask = invertMask(ensureLayerMask(layer, w, h))
        return {
          halftoneLayers: s.halftoneLayers.map((l) => (l.id === layer.id ? { ...l, mask } : l)),
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
    fillHalftoneActiveMask: () => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        if (layer.locked) return {}
        const { w, h } = canvasWH(layer.params)
        return {
          halftoneLayers: s.halftoneLayers.map((l) =>
            l.id === layer.id ? { ...l, mask: createFullMask(w, h) } : l,
          ),
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
    maskRestAsNewLayer: () => {
      set((s) => {
        const layer = pickActive(s.halftoneLayers, s.halftoneActiveLayerId)
        const { w, h } = canvasWH(layer.params)
        const current = ensureLayerMask(layer, w, h)
        const restMask = invertMask(current)
        const punchedOthers = punchFromLayers(
          s.halftoneLayers.filter((l) => l.id !== layer.id),
          restMask,
          w,
          h,
        )
        const newLayer = createHalftoneLayer(layer.params, {
          name: `Rest of ${layer.name}`,
          mask: restMask,
        })
        return {
          halftoneLayers: [
            ...s.halftoneLayers.map((l) =>
              l.id === layer.id ? l : (punchedOthers.find((p) => p.id === l.id) ?? l),
            ),
            newLayer,
          ],
          halftoneActiveLayerId: newLayer.id,
          halftoneParams: newLayer.params,
          halftoneMaskEditing: true,
        }
      })
      saveSoon()
    },
  }
}
