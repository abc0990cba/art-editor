/**
 * Hover preview of the paint tools: the brush footprint (snapped tip, lattice blob, single cell or
 * the selection region a fill would re-fill) plus translucent symmetry ghosts. Called inside the
 * overlay's doc-space transform; drawn screen-constant so it reads on any background.
 */

import type { StageTheme, SymmetryState } from '../../engine/core/doc.ts'
import { symmetryPoints } from '../../engine/effects/symmetry.ts'
import type { Grid } from '../../engine/grids/index.ts'
import { framePath, modulePath, type ModularGrid } from '../../engine/modular/index.ts'
import { brushAnchor } from '../../engine/paint/brush.ts'
import { isShapeTool } from '../../engine/shapes/index.ts'
import type { Tool } from '../../state/editor.store.ts'
import { blobCells, polyPath } from './canvas-stage.util.ts'

export interface ToolHoverDraw {
  ctx: CanvasRenderingContext2D
  zoom: number
  hoverIdx: number
  tool: Tool
  color: string
  brushSize: number
  brushSnap: boolean
  isSquare: boolean
  /** When set, hover paints modular inner module or outer frame under the pointer. */
  modularGrid: ModularGrid | null
  /** Construction grids: SVG path of the hovered face (already includes symmetry copies). */
  arrangementFacePath: string | null
  grid: Grid
  bw: number
  bh: number
  sub: number
  cellObj: Uint32Array | null
  tipOffsets: [number, number][]
  symmetry: SymmetryState
  radialOpts: Parameters<typeof symmetryPoints>[7]
  expand: (idx: number) => number[]
  selection: number[]
  /** Cached outline of the current selection (fill over a selected shape previews it) */
  selOutPath: Path2D | null
  theme: StageTheme
}

function addModularPaint(into: Path2D, grid: ModularGrid, idx: number): void {
  const face = idx % grid.count
  const slot = grid.box(face)
  if (!slot) return
  const d =
    idx >= grid.count
      ? framePath(slot, grid.spec.module, grid.insetRef)
      : modulePath(slot, grid.spec.module, grid.insetRef)
  into.addPath(new Path2D(d))
}

/** Footprint of the single-cell tools: fill (or its selection re-fill region) and connector. */
function singleCellFoot(d: ToolHoverDraw, foot: Path2D, ghosts: Path2D): boolean {
  let hasGhosts = false
  // construction-grid hover path already unions the symmetry orbit — paint once, no lattice expand
  if (d.arrangementFacePath) {
    foot.addPath(new Path2D(d.arrangementFacePath))
    return false
  }
  const cellRects = (idx: number, into: Path2D) => {
    if (d.modularGrid) addModularPaint(into, d.modularGrid, idx)
    else if (d.isSquare) {
      const gx = idx % d.bw
      const gy = Math.floor(idx / d.bw)
      into.rect(gx / d.sub, gy / d.sub, 1 / d.sub, 1 / d.sub)
    } else {
      polyPath(into, d.grid.polygon(idx))
    }
  }
  // fill over a selected shape re-fills the whole selection: preview that region
  const fillHitObj = d.tool === 'fill' ? (d.cellObj?.[d.hoverIdx] ?? 0) : 0
  const selFoot = fillHitObj > 0 && d.selection.includes(fillHitObj) ? d.selOutPath : null
  if (selFoot) {
    foot.addPath(selFoot)
    return false
  }
  cellRects(d.hoverIdx, foot)
  if (d.tool === 'fill' && d.symmetry.mode !== 'none') {
    for (const si of d.expand(d.hoverIdx)) {
      if (si === d.hoverIdx) continue
      cellRects(si, ghosts)
      hasGhosts = true
    }
  }
  return hasGhosts
}

/** Footprint of the square-grid brush: the snapped tip pattern at every symmetry copy. */
function squareTipFoot(d: ToolHoverDraw, foot: Path2D, ghosts: Path2D): boolean {
  const bx = d.hoverIdx % d.bw
  const by = Math.floor(d.hoverIdx / d.bw)
  const [ax, ay] = brushAnchor(bx, by, d.brushSize, d.brushSnap)
  const orbit =
    d.symmetry.mode === 'none'
      ? [[ax, ay]]
      : symmetryPoints(
          ax,
          ay,
          d.bw,
          d.bh,
          d.symmetry.mode,
          d.symmetry.n,
          d.symmetry.cell,
          d.radialOpts,
        )
  let hasGhosts = false
  // symmetryPoints lists the anchor first; the remaining copies are ghosts
  orbit.forEach(([ox, oy], oi) => {
    for (const [dx, dy] of d.tipOffsets) {
      const x = ox + dx
      const y = oy + dy
      if (x < 0 || y < 0 || x >= d.bw || y >= d.bh) continue
      if (oi === 0) foot.rect(x / d.sub, y / d.sub, 1 / d.sub, 1 / d.sub)
      else {
        ghosts.rect(x / d.sub, y / d.sub, 1 / d.sub, 1 / d.sub)
        hasGhosts = true
      }
    }
  })
  return hasGhosts
}

/**
 * Modular brush hover: tip in face space without lattice block-snap; draws the inner module or
 * outer frame for the region under the cursor.
 */
function modularTipFoot(d: ToolHoverDraw, foot: Path2D, ghosts: Path2D): boolean {
  const grid = d.modularGrid!
  const faceCount = grid.count
  const regionBase = d.hoverIdx >= faceCount ? faceCount : 0
  const face = d.hoverIdx % faceCount
  const bx = face % d.bw
  const by = Math.floor(face / d.bw)
  const [ax, ay] = d.brushSnap ? [bx, by] : brushAnchor(bx, by, d.brushSize, false)
  const orbit =
    d.symmetry.mode === 'none'
      ? [[ax, ay]]
      : symmetryPoints(
          ax,
          ay,
          d.bw,
          d.bh,
          d.symmetry.mode,
          d.symmetry.n,
          d.symmetry.cell,
          d.radialOpts,
        )
  let hasGhosts = false
  orbit.forEach(([ox, oy], oi) => {
    for (const [dx, dy] of d.tipOffsets) {
      const x = ox + dx
      const y = oy + dy
      if (x < 0 || y < 0 || x >= d.bw || y >= d.bh) continue
      const idx = regionBase + y * d.bw + x
      if (oi === 0) addModularPaint(foot, grid, idx)
      else {
        addModularPaint(ghosts, grid, idx)
        hasGhosts = true
      }
    }
  })
  return hasGhosts
}

/** Footprint of the non-square grids: a lattice blob at every symmetry copy. */
function blobFoot(d: ToolHoverDraw, foot: Path2D, ghosts: Path2D): boolean {
  let hasGhosts = false
  const blob = blobCells(d.grid, d.hoverIdx, d.brushSize * d.brushSize)
  for (const bi of blob) {
    polyPath(foot, d.grid.polygon(bi))
    if (d.symmetry.mode !== 'none') {
      for (const si of d.expand(bi)) {
        if (si === bi) continue
        polyPath(ghosts, d.grid.polygon(si))
        hasGhosts = true
      }
    }
  }
  return hasGhosts
}

/** Translucent symmetry ghosts (pencil/eraser/fill only). */
function paintGhosts(d: ToolHoverDraw, ghosts: Path2D, hasGhosts: boolean): void {
  if (!hasGhosts || (d.tool !== 'pencil' && d.tool !== 'eraser' && d.tool !== 'fill')) return
  d.ctx.globalAlpha = d.tool === 'eraser' ? 0.22 : 0.35
  d.ctx.fillStyle = d.tool === 'eraser' ? d.theme.hover : d.color
  d.ctx.fill(ghosts, 'evenodd')
  d.ctx.globalAlpha = 1
}

/** Fill + halo + core outline of the footprint, reading on any background. */
function paintFoot(d: ToolHoverDraw, foot: Path2D): void {
  const { ctx, tool, color, theme } = d
  if (
    tool === 'pencil' ||
    tool === 'fill' ||
    tool === 'line' ||
    tool === 'rect' ||
    tool === 'ellipse' ||
    tool === 'connector' ||
    isShapeTool(tool)
  ) {
    ctx.globalAlpha = 0.4
    ctx.fillStyle = color
    ctx.fill(foot, 'evenodd')
    ctx.globalAlpha = 1
  } else if (tool === 'eraser') {
    ctx.globalAlpha = 0.3
    ctx.fillStyle = theme.hover
    ctx.fill(foot, 'evenodd')
    ctx.globalAlpha = 1
  }
  ctx.lineJoin = 'round'
  ctx.strokeStyle = theme.hoverHalo
  ctx.lineWidth = 4 / d.zoom
  ctx.stroke(foot)
  ctx.strokeStyle = theme.hover
  ctx.lineWidth = 1.75 / d.zoom
  ctx.stroke(foot)
}

export function drawToolHover(d: ToolHoverDraw): void {
  const foot = new Path2D()
  const ghosts = new Path2D()
  // arrangement faces are always whole-cell (CreateX), including pencil/eraser
  const singleCell = d.tool === 'fill' || d.tool === 'connector' || Boolean(d.arrangementFacePath)
  const hasGhosts = singleCell
    ? singleCellFoot(d, foot, ghosts)
    : d.modularGrid
      ? modularTipFoot(d, foot, ghosts)
      : d.isSquare
        ? squareTipFoot(d, foot, ghosts)
        : blobFoot(d, foot, ghosts)
  paintGhosts(d, ghosts, hasGhosts)
  paintFoot(d, foot)
}
