/// <reference lib="webworker" />
import { normalizeHalftoneParams, renderHalftone } from '../../engine/halftone/index.ts'

interface HalftoneRequest {
  id: number
  width: number
  height: number
  rgba: ArrayBuffer
  params: unknown
}

export interface HalftoneResponse {
  id: number
  svg?: string
  stats?: unknown
  error?: string
}

self.onmessage = (e: MessageEvent<HalftoneRequest>): void => {
  const { id, width, height, rgba, params } = e.data
  try {
    const result = renderHalftone(
      { width, height, data: new Uint8ClampedArray(rgba) },
      normalizeHalftoneParams(params),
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
