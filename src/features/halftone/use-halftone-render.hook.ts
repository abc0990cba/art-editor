import { useEffect, useRef, useState } from 'react'

import { layerToTransferable } from '../../engine/halftone/index.ts'
import { useStore } from '../../state/editor.store.ts'
import type { HalftoneResponse } from './halftone.worker.ts'

/** Debounced worker render for the halftone workspace. Stale responses are dropped by request id. */
export function useHalftoneRender(): void {
  const source = useStore((s) => s.halftoneSource)
  const params = useStore((s) => s.halftoneParams)
  const layers = useStore((s) => s.halftoneLayers)
  const workerRef = useRef<Worker | null>(null)
  const requestRef = useRef(0)
  // Bump when the worker becomes ready so the render effect re-runs (avoids mount race).
  const [workerGen, setWorkerGen] = useState(0)

  useEffect(() => {
    const worker = new Worker(new URL('./halftone.worker.ts', import.meta.url), { type: 'module' })
    workerRef.current = worker
    setWorkerGen((n) => n + 1)
    worker.onmessage = (e: MessageEvent<HalftoneResponse>) => {
      const { id, svg, stats, error } = e.data
      if (id !== requestRef.current) return
      if (error !== undefined || svg === undefined) {
        useStore.getState().setHalftoneStatus('error', error ?? 'render failed')
        return
      }
      useStore.getState().setHalftoneResult({ svg, stats: stats as never })
    }
    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    const worker = workerRef.current
    if (!worker) return
    const store = useStore.getState()
    if (!source) {
      requestRef.current++
      store.setHalftoneResult(null)
      return
    }
    const id = ++requestRef.current
    const payloadLayers = layers.map(layerToTransferable)
    const timer = setTimeout(() => {
      store.setHalftoneStatus('rendering')
      const copy = source.data.slice()
      worker.postMessage(
        {
          id,
          width: source.width,
          height: source.height,
          rgba: copy.buffer,
          params,
          layers: payloadLayers,
        },
        [copy.buffer],
      )
    }, 150)
    return () => clearTimeout(timer)
  }, [source, params, layers, workerGen])
}
