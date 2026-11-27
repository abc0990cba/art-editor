import { gridCoveragePoly } from '../../engine/grids/index.ts'
import { checkerTileFor } from './canvas-stage.util.ts'
import { strokeDiffusionContour } from './diffusion-guides.util.ts'
import { buildLayer, pathId, type StagePaintParams } from './stage-paint.util.ts'

/**
 * Baked full-screen under/overlays of the base canvas: the background (solid fill or the
 * checkerboard pattern) below the artwork and the grid lines plus diffusion contour above it. Both
 * rebuild only when their inputs change (view, size, dpr, theme, grid, doc) — stroke frames then
 * composite them as single blits instead of re-stroking thousands of grid line segments per frame.
 */

/** Grid-on / diffusion-on gates for the baked grid layer (zoom thresholds included). */
function gridVisibility(p: StagePaintParams): { gridOn: boolean; diffusionOn: boolean } {
  // Lattice docs: 4 screen px per doc unit. Arrangement tracks are tens of units wide —
  // show the overlay once a typical wide track is at least ~4 px on screen (fit zoom is often < 2).
  const coarse = p.doc.docKind === 'arrangement'
  const minGridZoom = coarse ? 4 / 48 : 4
  const minDiffZoom = coarse ? 2 / 48 : 2
  // Per-pattern construction-grid toggle (Guide brightness section) hides guides entirely
  const guidesHidden = p.doc.docKind === 'arrangement' && p.arrangementGuideTone?.visible === false
  return {
    gridOn: p.showGrid && !guidesHidden && p.view.zoom >= minGridZoom,
    diffusionOn: p.showDiffusion && p.view.zoom >= minDiffZoom && p.contourPath != null,
  }
}

function viewKeyOf(p: StagePaintParams, size: { w: number; h: number; dpr: number }): string {
  return `${p.view.x}|${p.view.y}|${p.view.zoom}|${size.w}|${size.h}|${size.dpr}`
}

/**
 * Clip path of the drawable coverage, or null when the plate is a full rect and a plain fillRect is
 * exact. Radial plates clip at the inscribed disc, rotated plates at the turned rect — nothing may
 * paint where no cell can exist.
 */
function coverageClipPath(p: StagePaintParams): Path2D | null {
  const pts = gridCoveragePoly(p.doc)
  const full =
    pts.length === 4 &&
    pts[0]!.x === 0 &&
    pts[0]!.y === 0 &&
    pts[1]!.x === p.extent.w &&
    pts[2]!.y === p.extent.h
  if (full) return null
  const path = new Path2D()
  pts.forEach((pt, i) => (i === 0 ? path.moveTo(pt.x, pt.y) : path.lineTo(pt.x, pt.y)))
  path.closePath()
  return path
}

export function ensureBackground(
  p: StagePaintParams,
  size: { dpr: number; w: number; h: number },
): void {
  const d = p.doc
  const bgKey = `${viewKeyOf(p, size)}|${p.resolvedTheme}|${d.bg ?? ''}|${d.gridType}|${d.cols}|${d.rows}|${d.gridRotation ?? 0}`
  if (p.state.bg && p.state.bgKey === bgKey) return
  p.state.bgKey = bgKey
  p.state.bg ??= document.createElement('canvas')
  buildLayer(p.state.bg, size, (g) => {
    g.save()
    g.translate(p.view.x, p.view.y)
    g.scale(p.view.zoom, p.view.zoom)
    const clip = coverageClipPath(p)
    if (clip) g.clip(clip)
    if (p.doc.bg) {
      g.fillStyle = p.doc.bg
      g.fillRect(0, 0, p.extent.w, p.extent.h)
    } else {
      const pattern = g.createPattern(checkerTileFor(p.resolvedTheme, p.stage), 'repeat')
      if (pattern) {
        g.imageSmoothingEnabled = false
        g.fillStyle = pattern
        g.fillRect(0, 0, p.extent.w, p.extent.h)
        g.imageSmoothingEnabled = true
      }
    }
    g.restore()
  })
}

export function ensureGrid(p: StagePaintParams, size: { dpr: number; w: number; h: number }): void {
  const { gridOn, diffusionOn } = gridVisibility(p)
  const tone = p.arrangementGuideTone
  const toneKey = tone
    ? `|t${tone.tracks}|c${tone.corners}|n${tone.centers}|v${tone.visible === false ? 0 : 1}`
    : ''
  const gridKey = `${viewKeyOf(p, size)}|${p.resolvedTheme}|${gridOn ? 1 : 0}${diffusionOn ? 1 : 0}|${pathId(p.gridLinePaths)}|${pathId(p.gridOverlayPath)}|${pathId(p.contourPath)}${toneKey}`
  if (p.state.gridKey === gridKey) return
  p.state.gridKey = gridKey
  if (!gridOn && !diffusionOn) {
    // nothing to overlay — drop the layer so the per-frame blit skips entirely
    p.state.grid = null
    return
  }
  p.state.grid ??= document.createElement('canvas')
  buildLayer(p.state.grid, size, (g) => {
    g.save()
    g.translate(p.view.x, p.view.y)
    g.scale(p.view.zoom, p.view.zoom)
    strokeGridPaths(p, g, gridOn)
    if (diffusionOn && p.contourPath) {
      strokeDiffusionContour(g, p.contourPath, p.view.zoom, p.stage)
    }
    g.restore()
  })
}

function strokeGridPaths(p: StagePaintParams, g: CanvasRenderingContext2D, gridOn: boolean): void {
  if (!gridOn) return
  if (p.doc.docKind === 'arrangement' && p.gridLinePaths) {
    // Multi-tone arrangement guides: tracks / corner circles / inner square — user-tunable opacity.
    const lp = p.gridLinePaths
    const z = p.view.zoom
    const tone = p.arrangementGuideTone ?? { tracks: 0.85, corners: 0.7, centers: 0.95 }
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.save()
    g.globalAlpha = tone.tracks
    g.strokeStyle = p.stage.gridMajor
    g.lineWidth = 2 / z
    g.stroke(lp.cell)
    if (lp.pixel) {
      g.globalAlpha = tone.corners
      g.strokeStyle = p.stage.pixelLine
      g.lineWidth = 1.6 / z
      g.stroke(lp.pixel)
    }
    if (lp.major) {
      g.globalAlpha = tone.centers
      g.strokeStyle = p.stage.guide
      g.lineWidth = 1.85 / z
      g.stroke(lp.major)
    }
    g.restore()
    return
  }
  if (p.gridLinePaths) {
    const lp = p.gridLinePaths
    g.strokeStyle = p.stage.gridLine
    g.lineWidth = 1 / p.view.zoom
    g.stroke(lp.cell)
    if (lp.pixel) {
      g.strokeStyle = p.stage.pixelLine
      g.stroke(lp.pixel)
    }
    if (lp.major) {
      g.strokeStyle = p.stage.gridMajor
      g.lineWidth = 1.6 / p.view.zoom
      g.stroke(lp.major)
    }
    if (lp.half) {
      g.strokeStyle = p.stage.pixelLine
      g.lineWidth = 1 / p.view.zoom
      g.stroke(lp.half)
    }
  } else if (p.gridOverlayPath) {
    g.strokeStyle = p.stage.gridLine
    g.lineWidth = 1.5 / p.view.zoom
    g.stroke(p.gridOverlayPath)
  }
}
