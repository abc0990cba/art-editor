/// <reference lib="webworker" />
import {
  normalizeHalftoneLayers,
  normalizeHalftoneParams,
  renderHalftone,
  renderHalftoneLayers,
} from '../../engine/halftone/index.ts'

interface HalftoneRequest {
  id: number
  width: number
  height: number
  rgba: ArrayBuffer
  params: unknown
  /** When present and non-empty, composite every layer; otherwise single-stack params. */
  layers?: unknown
}

export interface HalftoneResponse {
  id: number
  svg?: string
  stats?: unknown
  error?: string
}

self.onmessage = (e: MessageEvent<HalftoneRequest>): void => {
  const { id, width, height, rgba, params, layers } = e.data
  try {
    const bitmap = { width, height, data: new Uint8ClampedArray(rgba) }
    const result =
      layers == null
        ? renderHalftone(bitmap, normalizeHalftoneParams(params))
        : renderHalftoneLayers(
            bitmap,
            normalizeHalftoneLayers(layers, normalizeHalftoneParams(params)),
          )
    const response: HalftoneResponse = { id, svg: result.svg, stats: result.stats }
    ;(self as unknown as Worker).postMessage(response)
  } catch (error) {
    const response: HalftoneResponse = {
      id,
      error: error instanceof Error ? error.message : String(error),
    }
    ;(self as unknown as Worker).postMessage(response)
  }
}
