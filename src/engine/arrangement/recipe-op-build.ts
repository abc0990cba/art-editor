/** Compile recipe layer ops into guide primitives (BOARD coords). */
import { cellFillPrimitives, type CellFillShape } from './cell-fills.ts'
import { BOARD, type Primitive, type Seg } from './geometry.ts'
import type { GridParams } from './grid-params.ts'
import {
  circle,
  parallels,
  rings,
  seg,
  squares,
  through,
  trackCellFills,
  trackSquares,
} from './grids.ts'
import {
  arcGuides,
  diamondGuides,
  roseGuides,
  spiralGuides,
  starGuides,
  triLatticeGuides,
  waveGuides,
} from './recipe-op-extra.ts'
import type { RecipeOp, RecipeStampOp } from './recipe-ops.ts'

const S = BOARD
const C = S / 2
const SQRT3 = Math.sqrt(3)

function num(p: GridParams, key: string, fallback: number): number {
  const v = p[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function offsetPrims(prims: readonly Primitive[], dx: number, dy: number): Primitive[] {
  if (dx === 0 && dy === 0) return prims.slice()
  return prims.map((p) => {
    if (p.kind === 'seg') {
      return { ...p, x1: p.x1 + dx, y1: p.y1 + dy, x2: p.x2 + dx, y2: p.y2 + dy }
    }
    return { ...p, cx: p.cx + dx, cy: p.cy + dy }
  })
}

function rotatePrims(
  prims: readonly Primitive[],
  cx: number,
  cy: number,
  deg: number,
): Primitive[] {
  if (deg % 360 === 0) return prims.slice()
  const a = (deg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const rot = (x: number, y: number): [number, number] => {
    const dx = x - cx
    const dy = y - cy
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]
  }
  return prims.map((p) => {
    if (p.kind === 'seg') {
      const [x1, y1] = rot(p.x1, p.y1)
      const [x2, y2] = rot(p.x2, p.y2)
      return { ...p, x1, y1, x2, y2 }
    }
    const [nx, ny] = rot(p.cx, p.cy)
    return { ...p, cx: nx, cy: ny }
  })
}

function hexLatticeGuides(step: number): Seg[] {
  const side = Math.max(4, step)
  const w = SQRT3 * side
  const rowH = 1.5 * side
  const out: Seg[] = []
  const rows = Math.ceil(S / rowH) + 1
  const cols = Math.ceil(S / w) + 1
  for (let j = -1; j <= rows; j++) {
    for (let i = -1; i <= cols; i++) {
      const oddRow = j % 2 === 0 ? 0 : w / 2
      const cx = C + i * w + oddRow
      const cy = C + j * rowH
      const pts = Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 180) * (60 * k - 90)
        return [cx + side * Math.cos(a), cy + side * Math.sin(a)] as [number, number]
      })
      for (let k = 0; k < 6; k++) {
        const a = pts[k]!
        const b = pts[(k + 1) % 6]!
        out.push(seg(a[0], a[1], b[0], b[1]))
      }
    }
  }
  return out
}

function polyGuides(points: readonly [number, number][]): Seg[] {
  if (points.length < 2) return []
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length]!
    return seg(p[0], p[1], q[0], q[1])
  })
}

function buildStamp(stamp: RecipeStampOp, p: GridParams): Primitive[] {
  if (stamp.op === 'seg') return [seg(stamp.x1, stamp.y1, stamp.x2, stamp.y2)]
  if (stamp.op === 'circle') return [circle(stamp.cx, stamp.cy, Math.max(0.5, stamp.r))]
  if (stamp.op === 'poly') return polyGuides(stamp.points)
  if (stamp.op === 'spokes') {
    const count = Math.max(2, Math.round(stamp.count ?? num(p, 'spokes', 12)))
    const cx = stamp.cx ?? C
    const cy = stamp.cy ?? C
    const deg = 180 / count
    return Array.from({ length: count }, (_, k) => through(cx, cy, k * deg))
  }
  if (stamp.op === 'rings') {
    const step = stamp.step ?? num(p, 'ringStep', num(p, 'step', 15))
    const count = Math.max(1, Math.round(stamp.count ?? num(p, 'count', 8)))
    return rings(stamp.cx ?? C, stamp.cy ?? C, step, count)
  }
  return []
}

function cellFillGuides(layer: Extract<RecipeOp, { op: 'cellFills' }>, p: GridParams): Primitive[] {
  const wapple = Math.round(num(p, 'cornerStyle', 0)) >= 1 || Math.round(num(p, 'shape', 0)) >= 2
  const fillShape: CellFillShape = wapple ? 2 : 1
  const inner = layer.inner ?? num(p, 'inner', 0.85)
  const innerNarrow = num(p, 'innerNarrow', inner)
  const round = num(p, 'round', 0)
  const roundNarrow = num(p, 'roundNarrow', round)
  const corner = layer.corner ?? num(p, 'corner', 0.35)
  const cornerNarrow = num(p, 'cornerNarrow', 0.2)
  const corners = {
    tl: num(p, 'cornerTl', corner),
    tr: num(p, 'cornerTr', corner),
    br: num(p, 'cornerBr', corner),
    bl: num(p, 'cornerBl', corner),
  }
  const cornersNarrow = {
    tl: cornerNarrow,
    tr: cornerNarrow,
    br: cornerNarrow,
    bl: cornerNarrow,
  }
  const smooth = num(p, 'smooth', 0.85)
  const cellCornerStyle = num(p, 'cellCornerStyle', 0)
  const alt = layer.alt ?? num(p, 'alt', 0)
  if (alt >= 0.5) {
    return trackCellFills({
      wide: layer.wide ?? num(p, 'wide', 28),
      gutter: layer.gutter ?? num(p, 'gutter', 12),
      shape: fillShape,
      inner,
      innerNarrow,
      round,
      roundNarrow,
      corner,
      cornerNarrow,
      corners,
      cornersNarrow,
      smooth,
      cellCornerStyle,
    })
  }
  const step = layer.step ?? num(p, 'step', 20)
  const out: Primitive[] = []
  for (let y = 0; y < S - 1e-6; y += step) {
    for (let x = 0; x < S - 1e-6; x += step) {
      const w = Math.min(step, S - x)
      const h = Math.min(step, S - y)
      if (w < 1 || h < 1) continue
      out.push(
        ...cellFillPrimitives({
          x,
          y,
          w,
          h,
          shape: fillShape,
          inner,
          round,
          corner,
          corners,
          smooth,
          cellCornerStyle,
        }),
      )
    }
  }
  return out
}

function buildOrtho(layer: Extract<RecipeOp, { op: 'orthoTracks' }>, p: GridParams): Primitive[] {
  const alt = layer.alt ?? num(p, 'alt', 0)
  if (alt >= 0.5) {
    return trackSquares(layer.wide ?? num(p, 'wide', 20), layer.gutter ?? num(p, 'gutter', 8))
  }
  return squares(layer.step ?? num(p, 'step', 15))
}

function buildSpokes(layer: Extract<RecipeOp, { op: 'spokes' }>, p: GridParams): Primitive[] {
  const count = Math.max(2, Math.round(layer.count ?? num(p, 'spokes', 12)))
  const cx = layer.cx ?? C
  const cy = layer.cy ?? C
  const deg = 180 / count
  return Array.from({ length: count }, (_, k) => through(cx, cy, k * deg))
}

function buildRings(layer: Extract<RecipeOp, { op: 'rings' }>, p: GridParams): Primitive[] {
  const step = layer.step ?? num(p, 'ringStep', num(p, 'step', 15))
  const count = Math.max(1, Math.round(layer.count ?? num(p, 'count', 8)))
  return rings(layer.cx ?? C, layer.cy ?? C, step, count)
}

function buildArrayRect(layer: Extract<RecipeOp, { op: 'arrayRect' }>, p: GridParams): Primitive[] {
  const stamp = buildStamp(layer.stamp, p)
  const out: Primitive[] = []
  const cols = Math.max(1, Math.round(layer.cols))
  const rows = Math.max(1, Math.round(layer.rows))
  const ox = layer.ox ?? 0
  const oy = layer.oy ?? 0
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      out.push(...offsetPrims(stamp, ox + i * layer.pitchX, oy + j * layer.pitchY))
    }
  }
  return out
}

function buildArrayRadial(
  layer: Extract<RecipeOp, { op: 'arrayRadial' }>,
  p: GridParams,
): Primitive[] {
  const stamp = buildStamp(layer.stamp, p)
  const out: Primitive[] = []
  const count = Math.max(1, Math.round(layer.count))
  const cx = layer.cx ?? C
  const cy = layer.cy ?? C
  const phase = layer.phase ?? 0
  for (let k = 0; k < count; k++) {
    const deg = phase + (360 * k) / count
    const a = (deg * Math.PI) / 180
    const tx = cx + layer.radius * Math.cos(a)
    const ty = cy + layer.radius * Math.sin(a)
    out.push(...rotatePrims(offsetPrims(stamp, tx - C, ty - C), tx, ty, deg))
  }
  return out
}

type OpBuilder = (layer: RecipeOp, p: GridParams) => Primitive[]

const OP_BUILDERS: Record<RecipeOp['op'], OpBuilder> = {
  orthoTracks: (layer, p) => buildOrtho(layer as Extract<RecipeOp, { op: 'orthoTracks' }>, p),
  squares: (layer, p) =>
    squares((layer as Extract<RecipeOp, { op: 'squares' }>).step ?? num(p, 'step', 15)),
  cellFills: (layer, p) => cellFillGuides(layer as Extract<RecipeOp, { op: 'cellFills' }>, p),
  parallels: (layer, p) => {
    const L = layer as Extract<RecipeOp, { op: 'parallels' }>
    return parallels(L.angle, Math.max(2, L.step ?? num(p, 'step', 15)))
  },
  spokes: (layer, p) => buildSpokes(layer as Extract<RecipeOp, { op: 'spokes' }>, p),
  rings: (layer, p) => buildRings(layer as Extract<RecipeOp, { op: 'rings' }>, p),
  seg: (layer) => {
    const L = layer as Extract<RecipeOp, { op: 'seg' }>
    return [seg(L.x1, L.y1, L.x2, L.y2)]
  },
  circle: (layer) => {
    const L = layer as Extract<RecipeOp, { op: 'circle' }>
    return [circle(L.cx, L.cy, Math.max(0.5, L.r))]
  },
  poly: (layer) => polyGuides((layer as Extract<RecipeOp, { op: 'poly' }>).points),
  hexLattice: (layer, p) =>
    hexLatticeGuides((layer as Extract<RecipeOp, { op: 'hexLattice' }>).step ?? num(p, 'step', 20)),
  arrayRect: (layer, p) => buildArrayRect(layer as Extract<RecipeOp, { op: 'arrayRect' }>, p),
  arrayRadial: (layer, p) => buildArrayRadial(layer as Extract<RecipeOp, { op: 'arrayRadial' }>, p),
  wave: (layer) => waveGuides(layer as Extract<RecipeOp, { op: 'wave' }>),
  spiral: (layer) => spiralGuides(layer as Extract<RecipeOp, { op: 'spiral' }>),
  rose: (layer) => roseGuides(layer as Extract<RecipeOp, { op: 'rose' }>),
  star: (layer) => starGuides(layer as Extract<RecipeOp, { op: 'star' }>),
  arcs: (layer) => arcGuides(layer as Extract<RecipeOp, { op: 'arcs' }>),
  diamond: (layer, p) =>
    diamondGuides((layer as Extract<RecipeOp, { op: 'diamond' }>).step ?? num(p, 'step', 20)),
  triLattice: (layer, p) =>
    triLatticeGuides((layer as Extract<RecipeOp, { op: 'triLattice' }>).step ?? num(p, 'step', 22)),
}

/** Compile one recipe layer against resolved shared params. */
export function buildOpPrimitives(layer: RecipeOp, p: GridParams): Primitive[] {
  return OP_BUILDERS[layer.op](layer, p)
}
