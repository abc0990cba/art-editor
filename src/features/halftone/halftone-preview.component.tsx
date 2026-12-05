import { useEffect, useRef, useState, type ReactElement } from 'react'

import type { HalftoneFit } from '../../engine/halftone/index.ts'
import type { ImportBitmap } from '../../engine/import/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CompareSplit } from '../../shared/ui/compare-split.component.tsx'
import { PanZoomPreview } from '../../shared/ui/pan-zoom-preview.component.tsx'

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
    </PanZoomPreview>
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
