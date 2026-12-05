import { describe, expect, it } from 'vitest'

import {
  createFullMask,
  createHalftoneLayer,
  normalizeHalftoneParams,
} from '../engine/halftone/index.ts'
import type { State } from './editor.store.ts'
import { buildHalftoneLayerActions, buildHalftoneRegionActions } from './halftone-layer.actions.ts'

function maskCoverage(data: Uint8Array): number {
  let sum = 0
  for (let i = 0; i < data.length; i++) sum += data[i] ?? 0
  return sum / (data.length * 255)
}

type SliceBits = Pick<
  State,
  | 'halftoneParams'
  | 'halftoneLayers'
  | 'halftoneActiveLayerId'
  | 'halftoneGuideMode'
  | 'halftoneMaskEditing'
  | 'halftoneMaskTool'
  | 'halftoneMaskMode'
>

function freshStore(): {
  get: () => SliceBits
  actions: ReturnType<typeof buildHalftoneLayerActions> &
    ReturnType<typeof buildHalftoneRegionActions>
  baseId: string
  w: number
  h: number
} {
  const params = normalizeHalftoneParams({ outputWidth: 64, outputHeight: 64 })
  const w = params.outputWidth
  const h = params.outputHeight
  const base = createHalftoneLayer(params, { name: 'Base', mask: createFullMask(w, h) })
  const box: { live: SliceBits } = {
    live: {
      halftoneParams: params,
      halftoneLayers: [base],
      halftoneActiveLayerId: base.id,
      halftoneGuideMode: 'idle',
      halftoneMaskEditing: false,
      halftoneMaskTool: 'rect',
      halftoneMaskMode: 'replace',
    },
  }
  const set = (partial: Partial<State> | ((prev: State) => Partial<State>)): void => {
    const patch = typeof partial === 'function' ? partial(box.live as unknown as State) : partial
    box.live = { ...box.live, ...(patch as SliceBits) }
  }
  return {
    get: () => box.live,
    actions: {
      ...buildHalftoneLayerActions(set, () => {}),
      ...buildHalftoneRegionActions(set, () => {}),
    },
    baseId: base.id,
    w,
    h,
  }
}

describe('halftone layer region actions', () => {
  it('splitVerticalStrips replaces stack with equal non-overlapping columns', () => {
    const { get, actions } = freshStore()
    actions.splitVerticalStrips(2)
    const layers = get().halftoneLayers
    expect(layers).toHaveLength(2)
    const left = layers[0]!.mask!
    const right = layers[1]!.mask!
    expect(maskCoverage(left.data)).toBeCloseTo(0.5, 1)
    expect(maskCoverage(right.data)).toBeCloseTo(0.5, 1)
    let overlap = 0
    for (let i = 0; i < left.data.length; i++) {
      if ((left.data[i] ?? 0) > 0 && (right.data[i] ?? 0) > 0) overlap++
    }
    expect(overlap).toBe(0)
  })

  it('splitRegionAsNewLayer punches the drawn rect out of every layer', () => {
    const { get, actions, baseId, w, h } = freshStore()
    actions.beginDrawRegion()
    expect(get().halftoneGuideMode).toBe('draw-region')
    expect(get().halftoneMaskTool).toBe('lasso')
    const mid = w / 2
    actions.splitRegionAsNewLayer({ kind: 'rect', x0: 0, y0: 0, x1: mid - 0.001, y1: h - 0.001 })
    expect(get().halftoneLayers).toHaveLength(2)
    expect(get().halftoneGuideMode).toBe('idle')
    expect(get().halftoneActiveLayerId).not.toBe(baseId)
    const baseLayer = get().halftoneLayers.find((l) => l.id === baseId)!
    const region = get().halftoneLayers.find((l) => l.id !== baseId)!
    expect(maskCoverage(region.mask!.data)).toBeCloseTo(0.5, 1)
    expect(maskCoverage(baseLayer.mask!.data)).toBeCloseTo(0.5, 1)
    actions.splitRegionAsNewLayer({
      kind: 'ellipse',
      x0: mid,
      y0: 0,
      x1: w - 0.001,
      y1: h / 2,
    })
    expect(get().halftoneLayers).toHaveLength(3)
    const masks = get().halftoneLayers.map((l) => l.mask!)
    let overlap = 0
    const n = masks[0]!.data.length
    for (let i = 0; i < n; i++) {
      let hit = 0
      for (const m of masks) {
        if ((m.data[i] ?? 0) > 0) hit++
      }
      if (hit > 1) overlap++
    }
    expect(overlap).toBe(0)
  })
})
