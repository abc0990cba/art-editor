import type { ReactElement } from 'react'

import {
  HALFTONE_DEMO_URLS,
  HALFTONE_PRESETS,
  canvasSizeFromBitmap,
  composeHalftonePreset,
  type HalftoneParams,
} from '../../engine/halftone/index.ts'
import type { Dict } from '../../shared/i18n/en.messages.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { decodeImageFile } from '../../shared/lib/decode-image.util.ts'
import { useStore } from '../../state/editor.store.ts'
import { useHalftonePresetThumbs } from './use-halftone-preset-thumbs.hook.ts'

const PRESET_KEYS: Record<string, keyof Dict> = {
  dots: 'halftone.preset.dots',
  'dots-fine': 'halftone.preset.dots-fine',
  lines: 'halftone.preset.lines',
  'lines-diag': 'halftone.preset.lines-diag',
  engrave: 'halftone.preset.engrave',
  'engrave-diag': 'halftone.preset.engrave-diag',
  circuit: 'halftone.preset.circuit',
  'one-bit': 'halftone.preset.one-bit',
  curves: 'halftone.preset.curves',
  hatch: 'halftone.preset.hatch',
  liquid: 'halftone.preset.liquid',
  'liquid-neon': 'halftone.preset.liquid-neon',
  blob: 'halftone.preset.blob',
  'soft-glow': 'halftone.preset.soft-glow',
  'mix-circle-square': 'halftone.preset.mix-circle-square',
  'mix-liquid': 'halftone.preset.mix-liquid',
  'mix-rows': 'halftone.preset.mix-rows',
  radial: 'halftone.preset.radial',
  'radial-tilt': 'halftone.preset.radial-tilt',
  ring: 'halftone.preset.ring',
  phyllotaxis: 'halftone.preset.phyllotaxis',
  stipple: 'halftone.preset.stipple',
  quadtree: 'halftone.preset.quadtree',
  duotone: 'halftone.preset.duotone',
  triangles: 'halftone.preset.triangles',
  poster: 'halftone.preset.poster',
  woodcut: 'halftone.preset.woodcut',
  mosaic: 'halftone.preset.mosaic',
  'hex-fine': 'halftone.preset.hex-fine',
  'square-tilt': 'halftone.preset.square-tilt',
  'capsule-rows': 'halftone.preset.capsule-rows',
}

function presetLabel(t: (k: keyof Dict) => string, id: string): string {
  const key = PRESET_KEYS[id]
  return key ? t(key) : id
}

/** Left-column preset gallery with live thumbs from bundled demo arts. */
export function HalftonePresets(): ReactElement {
  const { t } = useI18n()
  const params = useStore((s) => s.halftoneParams)
  const source = useStore((s) => s.halftoneSource)
  const apply = useStore((s) => s.applyHalftoneParams)
  const setSource = useStore((s) => s.setHalftoneSource)
  const thumbs = useHalftonePresetThumbs()

  const applyPreset = (
    partial: Partial<HalftoneParams>,
    size?: {
      outputWidth: number
      outputHeight: number
    },
  ) => {
    apply(
      composeHalftonePreset(partial, {
        outputWidth: size?.outputWidth ?? params.outputWidth,
        outputHeight: size?.outputHeight ?? params.outputHeight,
        sampleResolution: params.sampleResolution,
        fit: params.fit,
      }),
    )
  }

  const pick = async (
    partial: Partial<HalftoneParams>,
    demoId: keyof typeof HALFTONE_DEMO_URLS,
  ) => {
    if (!source) {
      try {
        const res = await fetch(HALFTONE_DEMO_URLS[demoId])
        const blob = await res.blob()
        const bitmap = await decodeImageFile(blob, 4096)
        const size = canvasSizeFromBitmap(bitmap.width, bitmap.height, params.sampleResolution)
        applyPreset(partial, size)
        setSource(bitmap, demoId)
      } catch {
        /* demo fetch failed */
      }
      return
    }
    applyPreset(partial)
  }

  return (
    <div className="flex flex-col gap-2 p-2">
      <div className="text-muted px-1 text-[10px] font-medium tracking-wide uppercase">
        {t('halftone.presets')}
      </div>
      <div className="flex flex-col gap-2 max-lg:flex-row max-lg:overflow-x-auto">
        {HALFTONE_PRESETS.map((preset) => {
          const thumb = thumbs[preset.id]
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => void pick(preset.params, preset.demo)}
              className="border-line bg-chip hover:bg-chip-active overflow-hidden rounded-md border text-left max-lg:min-w-36 max-lg:shrink-0"
            >
              <div className="bg-app aspect-[4/3] w-full">
                {thumb ? (
                  <img src={thumb} alt="" className="h-full w-full object-contain" />
                ) : (
                  <div className="text-muted flex h-full items-center justify-center text-[10px]">
                    …
                  </div>
                )}
              </div>
              <div className="px-2 py-1.5 text-xs max-lg:flex max-lg:min-h-11 max-lg:items-center">
                {presetLabel(t, preset.id)}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
