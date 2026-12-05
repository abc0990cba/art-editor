import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react'

import type { HalftoneMask } from '../../engine/halftone/index.ts'
import { useStore } from '../../state/editor.store.ts'
import type { HalftoneMaskTool } from '../../state/halftone.slice.ts'

/**
 * Document-space mask editor: paints a tint of the active layer mask and captures rect / ellipse /
 * lasso / polygon gestures mapped 1:1 to canvas coordinates (lives inside PanZoomPreview
 * transform).
 */
export function HalftoneMaskOverlay({
  width,
  height,
}: {
  width: number
  height: number
}): ReactElement | null {
  const layers = useStore((s) => s.halftoneLayers)
  const activeId = useStore((s) => s.halftoneActiveLayerId)
  const editing = useStore((s) => s.halftoneMaskEditing)
  const guideMode = useStore((s) => s.halftoneGuideMode)
  const tool = useStore((s) => s.halftoneMaskTool)
  const applyShape = useStore((s) => s.applyHalftoneMaskShape)
  const splitRegion = useStore((s) => s.splitRegionAsNewLayer)
  const layer = layers.find((l) => l.id === activeId) ?? layers[0]
  const mask = layer?.mask ?? null
  const locked = layer?.locked === true
  const drawingRegion = guideMode === 'draw-region'

  const commitShape = (
    shape:
      | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
      | { kind: 'ellipse'; x0: number; y0: number; x1: number; y1: number }
      | { kind: 'polygon'; points: [number, number][] },
  ): void => {
    if (drawingRegion) splitRegion(shape)
    else applyShape(shape)
  }

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const polyRef = useRef<[number, number][]>([])

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    c.width = width
    c.height = height
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    if (!editing) return
    if (mask) paintMaskTint(ctx, mask, width, height)
    if (draft) paintDraft(ctx, draft, tool)
  }, [mask, width, height, draft, tool, editing])

  if (!editing || !layer || locked || width < 1 || height < 1) return null

  const toLocal = (e: ReactPointerEvent): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * height
    return [x, y]
  }

  const onPointerDown = (e: ReactPointerEvent): void => {
    e.stopPropagation()
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const [x, y] = toLocal(e)
    if (tool === 'rect' || tool === 'ellipse') {
      setDraft({ kind: tool, x0: x, y0: y, x1: x, y1: y })
      return
    }
    if (tool === 'lasso') {
      polyRef.current = [[x, y]]
      setDraft({ kind: 'polygon', points: [[x, y]] })
      return
    }
    // polygon: accumulate clicks; double-click closes
    if (e.detail >= 2 && polyRef.current.length >= 3) {
      commitShape({ kind: 'polygon', points: [...polyRef.current] })
      polyRef.current = []
      setDraft(null)
      return
    }
    polyRef.current = [...polyRef.current, [x, y]]
    setDraft({ kind: 'polygon', points: [...polyRef.current] })
  }

  const onPointerMove = (e: ReactPointerEvent): void => {
    if (!draft) return
    e.stopPropagation()
    const [x, y] = toLocal(e)
    if (draft.kind === 'rect' || draft.kind === 'ellipse') {
      setDraft({ ...draft, x1: x, y1: y })
      return
    }
    if (tool === 'lasso' && draft.kind === 'polygon') {
      const pts = [...polyRef.current, [x, y] as [number, number]]
      setDraft({ kind: 'polygon', points: pts })
    }
  }

  const onPointerUp = (e: ReactPointerEvent): void => {
    e.stopPropagation()
    if (!draft) return
    if (draft.kind === 'rect' || draft.kind === 'ellipse') {
      const dx = Math.abs(draft.x1 - draft.x0)
      const dy = Math.abs(draft.y1 - draft.y0)
      if (dx >= 1 && dy >= 1) {
        commitShape({
          kind: draft.kind,
          x0: draft.x0,
          y0: draft.y0,
          x1: draft.x1,
          y1: draft.y1,
        })
      }
      setDraft(null)
      return
    }
    if (tool === 'lasso' && draft.kind === 'polygon') {
      const [x, y] = toLocal(e)
      const pts = [...polyRef.current, [x, y] as [number, number]]
      if (pts.length >= 3) commitShape({ kind: 'polygon', points: pts })
      polyRef.current = []
      setDraft(null)
    }
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="absolute inset-0 h-full w-full cursor-crosshair"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        setDraft(null)
        polyRef.current = []
      }}
    />
  )
}

type Draft =
  | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'ellipse'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'polygon'; points: [number, number][] }

function paintMaskTint(
  ctx: CanvasRenderingContext2D,
  mask: HalftoneMask,
  width: number,
  height: number,
): void {
  const img = ctx.createImageData(width, height)
  const mw = mask.width
  const mh = mask.height
  for (let y = 0; y < height; y++) {
    const sy = Math.min(mh - 1, Math.floor((y * mh) / height))
    for (let x = 0; x < width; x++) {
      const sx = Math.min(mw - 1, Math.floor((x * mw) / width))
      const cov = mask.data[sy * mw + sx] ?? 0
      if (cov < 8) continue
      const i = (y * width + x) * 4
      img.data[i] = 255
      img.data[i + 1] = 64
      img.data[i + 2] = 160
      img.data[i + 3] = Math.round((cov / 255) * 90)
    }
  }
  ctx.putImageData(img, 0, 0)
}

function paintDraft(ctx: CanvasRenderingContext2D, draft: Draft, tool: HalftoneMaskTool): void {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,80,180,0.95)'
  ctx.fillStyle = 'rgba(255,80,180,0.2)'
  ctx.lineWidth = Math.max(1, Math.min(widthHint(ctx), 2))
  if (draft.kind === 'rect') {
    const x = Math.min(draft.x0, draft.x1)
    const y = Math.min(draft.y0, draft.y1)
    const w = Math.abs(draft.x1 - draft.x0)
    const h = Math.abs(draft.y1 - draft.y0)
    ctx.fillRect(x, y, w, h)
    ctx.strokeRect(x, y, w, h)
  } else if (draft.kind === 'ellipse') {
    const cx = (draft.x0 + draft.x1) / 2
    const cy = (draft.y0 + draft.y1) / 2
    const rx = Math.abs(draft.x1 - draft.x0) / 2
    const ry = Math.abs(draft.y1 - draft.y0) / 2
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else if (draft.kind === 'polygon' && draft.points.length > 0) {
    const pts = draft.points
    ctx.beginPath()
    ctx.moveTo(pts[0]![0], pts[0]![1])
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i]![0], pts[i]![1])
    }
    if (tool === 'lasso' || pts.length > 2) ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function widthHint(ctx: CanvasRenderingContext2D): number {
  return Math.max(ctx.canvas.width, ctx.canvas.height) / 400
}
