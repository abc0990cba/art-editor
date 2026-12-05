import { useEffect, useState } from 'react'

import {
  HALFTONE_DEMO_URLS,
  HALFTONE_PRESETS,
  composeHalftonePreset,
  renderHalftone,
  type HalftoneDemoId,
} from '../../engine/halftone/index.ts'
import type { ImportBitmap } from '../../engine/import/index.ts'
import { decodeImageFile } from '../../shared/lib/decode-image.util.ts'

const THUMB_LONG = 280

/**
 * Renders a small SVG thumb per built-in preset from the bundled demo arts. Cached for the lifetime
 * of the presets panel.
 */
export function useHalftonePresetThumbs(): Record<string, string> {
  const [thumbs, setThumbs] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const run = async (): Promise<void> => {
      const demos = new Map<HalftoneDemoId, ImportBitmap>()
      for (const id of Object.keys(HALFTONE_DEMO_URLS) as HalftoneDemoId[]) {
        try {
          const res = await fetch(HALFTONE_DEMO_URLS[id])
          const blob = await res.blob()
          demos.set(id, await decodeImageFile(blob, THUMB_LONG * 2))
        } catch {
          /* demo missing — skip thumbs */
        }
      }
      if (cancelled) return
      const next: Record<string, string> = {}
      for (const preset of HALFTONE_PRESETS) {
        const bmp = demos.get(preset.demo)
        if (!bmp) continue
        const long = Math.max(bmp.width, bmp.height)
        const scale = THUMB_LONG / long
        const w = Math.max(64, Math.round(bmp.width * scale))
        const h = Math.max(64, Math.round(bmp.height * scale))
        // Keep mark pitch readable at thumb size (~0.55 of the 900px preset step, floor 5).
        const stepScale = Math.max(0.45, w / 900)
        const cell = Math.max(5, (preset.params.cellSize ?? 10) * stepScale)
        const spacing = Math.max(5, (preset.params.lineSpacing ?? 10) * stepScale)
        try {
          const result = renderHalftone(
            bmp,
            composeHalftonePreset(
              {
                ...preset.params,
                cellSize: cell,
                lineSpacing: spacing,
                stippleCount: Math.min(2500, preset.params.stippleCount ?? 2000),
                blur: Math.min(2.5, preset.params.blur ?? 2),
              },
              {
                outputWidth: w,
                outputHeight: h,
                sampleResolution: THUMB_LONG,
                fit: 'cover',
              },
            ),
            { budget: 8_000 },
          )
          next[preset.id] = URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' }))
        } catch {
          /* skip broken preset thumb */
        }
      }
      if (!cancelled) setThumbs(next)
    }
    void run()
    return () => {
      cancelled = true
      setThumbs((prev) => {
        for (const url of Object.values(prev)) URL.revokeObjectURL(url)
        return {}
      })
    }
  }, [])

  return thumbs
}
