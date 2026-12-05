import { useEffect, useRef, useState, type ReactElement } from 'react'

import type { HalftoneFit } from '../../engine/halftone/index.ts'
import type { ImportBitmap } from '../../engine/import/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CompareSplit } from '../../shared/ui/compare-split.component.tsx'
import { Chip } from '../../shared/ui/index.tsx'
import { PanZoomPreview } from '../../shared/ui/pan-zoom-preview.component.tsx'
import { useStore } from '../../state/editor.store.ts'
import { HalftoneMaskOverlay } from './halftone-mask-overlay.component.tsx'

/** Source / result compare preview for the halftone workspace (SVG via blob URL). */
export function HalftonePreview({
  source,
  svg,
  canvasW,
  canvasH,
  fit,
  busy = false,
}: {
  source: ImportBitmap
  svg: string | null
  canvasW: number
  canvasH: number
  fit: HalftoneFit
  busy?: boolean
}): ReactElement {
  const { t } = useI18n()
  const guideMode = useStore((s) => s.halftoneGuideMode)
  const cancelDraw = useStore((s) => s.cancelDrawRegion)
  const layers = useStore((s) => s.halftoneLayers)
  const activeId = useStore((s) => s.halftoneActiveLayerId)
  const drawing = guideMode === 'draw-region'
  const active = layers.find((l) => l.id === activeId) ?? layers[0]
  const activeEffect =
    active == null
      ? ''
      : active.params.placement === 'lattice'
        ? `${active.params.grid} · ${active.params.mark}`
        : active.params.placement
  const [zoom, setZoom] = useState(1)
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!svg) {
      setObjectUrl(null)
      return
    }
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    setObjectUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [svg])

  const w = canvasW || source.width
  const h = canvasH || source.height

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col">
      {drawing ? (
        <div className="border-accent-line bg-accent-soft text-accent-text text-label flex shrink-0 items-center gap-2 border-b px-3 py-2 leading-snug">
          <span className="min-w-0 flex-1">{t('halftone.guide.banner')}</span>
          <Chip onClick={() => cancelDraw()}>{t('halftone.guide.cancel')}</Chip>
        </div>
      ) : (
        active && (
          <div className="border-line text-muted text-overline flex shrink-0 items-center gap-2 border-b px-3 py-1.5 leading-snug">
            <span className="text-body shrink-0 font-medium uppercase">
              {t('halftone.guide.active')}
            </span>
            <span className="text-body min-w-0 truncate">{active.name}</span>
            <span className="shrink-0 tracking-wide uppercase">{activeEffect}</span>
          </div>
        )
      )}
      <PanZoomPreview
        width={w}
        height={h}
        fitLabel={t('halftone.fit')}
        onZoomChange={setZoom}
        busy={busy}
        busyLabel={t('workspace.processing')}
      >
        {objectUrl ? (
          <CompareSplit
            width={w}
            height={h}
            zoom={zoom}
            left={<SourceCanvas source={source} width={w} height={h} fit={fit} />}
            right={
              <img
                src={objectUrl}
                width={w}
                height={h}
                alt={t('halftone.result')}
                draggable={false}
                className="absolute inset-0 h-full w-full select-none"
              />
            }
          />
        ) : (
          <SourceCanvas source={source} width={w} height={h} fit={fit} />
        )}
        <HalftoneMaskOverlay width={w} height={h} />
      </PanZoomPreview>
    </div>
  )
}

/** Draw the source bitmap into the canvas using the same fit mode as the converter. */
function drawFitted(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  dstW: number,
  dstH: number,
  fit: HalftoneFit,
): void {
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, dstW, dstH)
  if (fit === 'stretch') {
    ctx.drawImage(src, 0, 0, dstW, dstH)
    return
  }
  const sx = dstW / src.width
  const sy = dstH / src.height
  const s = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy)
  const dw = src.width * s
  const dh = src.height * s
  const ox = (dstW - dw) / 2
  const oy = (dstH - dh) / 2
  ctx.drawImage(src, ox, oy, dw, dh)
}

function SourceCanvas({
  source,
  width,
  height,
  fit,
}: {
  source: ImportBitmap
  width: number
  height: number
  fit: HalftoneFit
}): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    c.width = width
    c.height = height
    const ctx = c.getContext('2d')
    if (!ctx) return
    const img = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height)
    const off = document.createElement('canvas')
    off.width = source.width
    off.height = source.height
    off.getContext('2d')?.putImageData(img, 0, 0)
    drawFitted(ctx, off, width, height, fit)
  }, [source, width, height, fit])
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />
}
