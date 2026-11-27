/**
 * The grid library.
 *
 * Every grid is a list of guide primitives on a 240×240 artboard. Guides may run past the artboard;
 * they are clipped when the grid is built. Each grid declares optional numeric params (step,
 * radius, wide/gutter, …); `build(params)` receives resolved defaults.
 */
import { cellFillPrimitives, tagRole, type CellFillShape } from './cell-fills.ts'
import { BOARD, type Circ, type Primitive, type Seg } from './geometry.ts'
import { defaultParams, resolveParams, type GridParamDef, type GridParams } from './grid-params.ts'

export type GridFamily = 'straight' | 'round' | 'radial'

export interface GridDef {
  /** Stable id. It is stored in saved drawings, so never rename it. */
  id: string
  name: string
  family: GridFamily
  /** One line on what the grid is good for. */
  hint: string
  params?: GridParamDef[]
  build: (params: GridParams) => Primitive[]
}

const S = BOARD
const C = S / 2
const SQRT3 = Math.sqrt(3)
const FAR = S * 4

const pStep = (def: number, max = 80): GridParamDef => ({
  id: 'step',
  labelKey: 'arrangement.param.step',
  min: 5,
  max,
  step: 1,
  default: def,
})
const pWide = (def = 20): GridParamDef => ({
  id: 'wide',
  labelKey: 'arrangement.param.wide',
  min: 4,
  max: 80,
  step: 1,
  default: def,
})
const pGutter = (def = 8): GridParamDef => ({
  id: 'gutter',
  labelKey: 'arrangement.param.gutter',
  min: 2,
  max: 60,
  step: 1,
  default: def,
})
/** 0 = uniform step, 1 = alternating wide/gutter tracks. */
const pAlt = (def = 0): GridParamDef => ({
  id: 'alt',
  labelKey: 'arrangement.param.alt',
  min: 0,
  max: 1,
  step: 1,
  default: def,
})
const pRadius = (def: number, max = 80): GridParamDef => ({
  id: 'radius',
  labelKey: 'arrangement.param.radius',
  min: 0,
  max,
  step: 0.5,
  default: def,
})
/** 0 = circular corner arcs, 1 = apple / wapple continuous corners */
const pCornerStyle = (def = 0): GridParamDef => ({
  id: 'cornerStyle',
  labelKey: 'arrangement.param.cornerStyle',
  min: 0,
  max: 1,
  step: 1,
  default: def,
})
const pCorner = (def: number, max = 80): GridParamDef => ({
  id: 'corner',
  labelKey: 'arrangement.param.corner',
  min: 0,
  max,
  step: 0.5,
  default: def,
})
const pCornerNarrow = (def: number, max = 80): GridParamDef => ({
  id: 'cornerNarrow',
  labelKey: 'arrangement.param.cornerNarrow',
  min: 0,
  max,
  step: 0.5,
  default: def,
})
const pCount = (def: number, max = 24): GridParamDef => ({
  id: 'count',
  labelKey: 'arrangement.param.count',
  min: 2,
  max,
  step: 1,
  default: def,
})
const pSpokes = (def: number, max = 36): GridParamDef => ({
  id: 'spokes',
  labelKey: 'arrangement.param.spokes',
  min: 2,
  max,
  step: 1,
  default: def,
})

export const seg = (x1: number, y1: number, x2: number, y2: number): Seg => ({
  kind: 'seg',
  x1,
  y1,
  x2,
  y2,
})

export const circle = (cx: number, cy: number, r: number): Circ => ({
  kind: 'circle',
  cx,
  cy,
  r,
})

export function through(px: number, py: number, deg: number): Seg {
  const a = (deg * Math.PI) / 180
  const dx = Math.cos(a) * FAR
  const dy = Math.sin(a) * FAR
  return seg(px - dx, py - dy, px + dx, py + dy)
}

export function parallels(deg: number, spacing: number, px = C, py = C): Seg[] {
  const a = (deg * Math.PI) / 180
  const nx = -Math.sin(a)
  const ny = Math.cos(a)
  const reach = Math.ceil((S * 1.5) / Math.max(spacing, 1))
  const out: Seg[] = []
  for (let k = -reach; k <= reach; k++) {
    out.push(through(px + nx * spacing * k, py + ny * spacing * k, deg))
  }
  return out
}

export function squares(step: number, offset = 0): Seg[] {
  const out: Seg[] = []
  const st = Math.max(1, step)
  for (let p = offset; p < S; p += st) {
    if (p <= 0) continue
    out.push(seg(p, 0, p, S), seg(0, p, S, p))
  }
  return out
}

type TrackSpan = { start: number; end: number; kind: 'wide' | 'gutter' }

/** Alternating wide / gutter spans covering [0, S], starting with a wide track. */
export function trackSpans(wide: number, gutter: number): TrackSpan[] {
  const w = Math.max(1, wide)
  const g = Math.max(1, gutter)
  const out: TrackSpan[] = []
  let p = 0
  let useWide = true
  while (p < S - 1e-6) {
    const size = useWide ? w : g
    const end = Math.min(S, p + size)
    if (end - p > 1e-6) out.push({ start: p, end, kind: useWide ? 'wide' : 'gutter' })
    p = end
    useWide = !useWide
  }
  return out
}

/** Alternating wide / gutter tracks (both axes), like modular gutters on a square plate. */
export function trackSquares(wide: number, gutter: number): Seg[] {
  const out: Seg[] = []
  const seen = new Set<number>()
  for (const span of trackSpans(wide, gutter)) {
    const k = Math.round(span.end * 1000) / 1000
    if (k <= 0 || k >= S || seen.has(k)) continue
    seen.add(k)
    out.push(seg(k, 0, k, S), seg(0, k, S, k))
  }
  return out
}

/**
 * Fill guides for every track cell, including rectangular corridors. Wide×wide uses sizeWide; any
 * cell that touches a gutter uses sizeNarrow. Each cell: 4 corner circles + 1 centre figure.
 */
export function trackCellFills(
  wide: number,
  gutter: number,
  shape: CellFillShape,
  sizeWide: number,
  sizeNarrow: number,
): Primitive[] {
  const spans = trackSpans(wide, gutter)
  const out: Primitive[] = []
  for (const row of spans) {
    for (const col of spans) {
      const cw = col.end - col.start
      const ch = row.end - row.start
      if (cw < 1e-6 || ch < 1e-6) continue
      const wideCell = col.kind === 'wide' && row.kind === 'wide'
      const size = wideCell ? sizeWide : sizeNarrow
      out.push(...cellFillPrimitives({ x: col.start, y: row.start, w: cw, h: ch, shape, size }))
    }
  }
  return out
}

function squareGuides(params: GridParams): Seg[] {
  if ((params['alt'] ?? 0) >= 0.5) {
    return trackSquares(params['wide'] ?? 20, params['gutter'] ?? 8)
  }
  return squares(params['step'] ?? 15)
}

export function rings(cx: number, cy: number, step: number, count: number): Circ[] {
  return Array.from({ length: count }, (_, i) => circle(cx, cy, step * (i + 1)))
}

function polygon(points: [number, number][]): Seg[] {
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length]!
    return seg(p[0], p[1], q[0], q[1])
  })
}

function hexCentres(side: number): [number, number][] {
  const w = SQRT3 * side
  const rowH = 1.5 * side
  const out: [number, number][] = []
  const rows = Math.ceil(S / rowH) + 2
  const cols = Math.ceil(S / w) + 2
  for (let j = -rows; j <= rows; j++) {
    for (let i = -cols; i <= cols; i++) {
      const x = C + i * w + (j % 2 !== 0 ? w / 2 : 0)
      const y = C + j * rowH
      if (x < -w || x > S + w || y < -2 * side || y > S + 2 * side) continue
      out.push([x, y])
    }
  }
  return out
}

function hexCorners(cx: number, cy: number, side: number): [number, number][] {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 180) * (60 * k - 90)
    return [cx + side * Math.cos(a), cy + side * Math.sin(a)] as [number, number]
  })
}

const triangleLines = (side: number): Seg[] => {
  const h = (side * SQRT3) / 2
  return [...parallels(0, h), ...parallels(60, h), ...parallels(120, h)]
}

const crossed = (step: number): Seg[] => [
  ...squares(step),
  ...parallels(45, step / Math.SQRT2),
  ...parallels(135, step / Math.SQRT2),
]

const squareParams = [pAlt(0), pStep(15), pWide(20), pGutter(8)]

export const GRIDS: GridDef[] = [
  {
    id: 'square',
    name: 'Square',
    family: 'straight',
    hint: 'Pixel marks and blocky letterforms. Toggle alt for wide/gutter tracks.',
    params: squareParams,
    build: (p) => squareGuides(p),
  },
  {
    id: 'square-fine',
    name: 'Fine square',
    family: 'straight',
    hint: 'The square grid at a finer pitch for more detail.',
    params: [pAlt(0), pStep(10), pWide(14), pGutter(6)],
    build: (p) => squareGuides(p),
  },
  {
    id: 'crossed',
    name: 'Crossed squares',
    family: 'straight',
    hint: 'Squares cut by both diagonals. Arrows, chevrons, folded ribbons.',
    params: [pStep(30)],
    build: (p) => crossed(p['step'] ?? 30),
  },
  {
    id: 'diamond',
    name: 'Diamond',
    family: 'straight',
    hint: 'A square grid turned 45 degrees.',
    params: [pStep(20)],
    build: (p) => {
      const step = (p['step'] ?? 20) / Math.SQRT2
      return [...parallels(45, step), ...parallels(135, step)]
    },
  },
  {
    id: 'triangle',
    name: 'Triangle',
    family: 'straight',
    hint: 'Equilateral triangles. Hexagons, stars and faceted shapes.',
    params: [pStep(20)],
    build: (p) => triangleLines(p['step'] ?? 20),
  },
  {
    id: 'isometric',
    name: 'Isometric',
    family: 'straight',
    hint: 'The triangle grid on its side, for cubes and 3D lettering.',
    params: [pStep(20)],
    build: (p) => {
      const h = ((p['step'] ?? 20) * SQRT3) / 2
      return [...parallels(90, h), ...parallels(30, h), ...parallels(150, h)]
    },
  },
  {
    id: 'honeycomb',
    name: 'Honeycomb',
    family: 'straight',
    hint: 'Hexagon cells.',
    params: [pStep(14)],
    build: (p) => {
      const side = p['step'] ?? 14
      return hexCentres(side).flatMap(([x, y]) => polygon(hexCorners(x, y, side)))
    },
  },
  {
    id: 'cubes',
    name: 'Tumbling blocks',
    family: 'straight',
    hint: 'Hexagons split into three rhombi. Reads as stacked cubes.',
    params: [pStep(20)],
    build: (p) => {
      const side = p['step'] ?? 20
      return hexCentres(side).flatMap(([x, y]) => {
        const pts = hexCorners(x, y, side)
        return [
          ...polygon(pts),
          seg(x, y, pts[1]![0], pts[1]![1]),
          seg(x, y, pts[3]![0], pts[3]![1]),
          seg(x, y, pts[5]![0], pts[5]![1]),
        ]
      })
    },
  },
  {
    id: 'bricks',
    name: 'Bricks',
    family: 'straight',
    hint: 'Offset courses of 2:1 bricks.',
    params: [pStep(15)],
    build: (p) => {
      const h = p['step'] ?? 15
      const w = h * 2
      const out: Seg[] = []
      const rows = Math.ceil(S / h) + 1
      for (let row = 0; row < rows; row++) {
        const y = row * h
        if (row > 0 && y < S) out.push(seg(0, y, S, y))
        for (let x = row % 2 ? h : w; x < S; x += w) out.push(seg(x, y, x, Math.min(S, y + h)))
      }
      return out
    },
  },
  {
    id: 'octagons',
    name: 'Octagons',
    family: 'straight',
    hint: 'Octagons with small squares between them.',
    params: [pStep(40)],
    build: (p) => {
      const pitch = p['step'] ?? 40
      const a = pitch / (1 + Math.SQRT2) / 2
      const out: Seg[] = []
      for (let cy = pitch / 2; cy < S; cy += pitch) {
        for (let cx = pitch / 2; cx < S; cx += pitch) {
          out.push(
            ...polygon([
              [cx - a, cy - pitch / 2],
              [cx + a, cy - pitch / 2],
              [cx + pitch / 2, cy - a],
              [cx + pitch / 2, cy + a],
              [cx + a, cy + pitch / 2],
              [cx - a, cy + pitch / 2],
              [cx - pitch / 2, cy + a],
              [cx - pitch / 2, cy - a],
            ]),
          )
        }
      }
      return out
    },
  },
  {
    id: 'circles-in-squares',
    name: 'Circles in squares',
    family: 'round',
    hint: 'Centre circle/square plus four corner circles per cell (incl. corridors). Wide/narrow corner radii.',
    params: [
      pAlt(0),
      pStep(20),
      pWide(24),
      pGutter(10),
      pCornerStyle(0),
      pCorner(10),
      pCornerNarrow(4),
    ],
    build: (p) => {
      // Track/square borders — separate overlay tone from fills.
      const guides = tagRole(squareGuides(p), 'track')
      // 0 = circular centre + corner circles; 1 = wapple centre. Legacy shape=2 → wapple.
      const wapple = Math.round(p['cornerStyle'] ?? 0) >= 1 || Math.round(p['shape'] ?? 0) >= 2
      const fillShape: CellFillShape = wapple ? 2 : 1
      const sizeWide = p['corner'] ?? 10
      const sizeNarrow = p['cornerNarrow'] ?? 4
      if ((p['alt'] ?? 0) >= 0.5) {
        return [
          ...guides,
          ...trackCellFills(p['wide'] ?? 24, p['gutter'] ?? 10, fillShape, sizeWide, sizeNarrow),
        ]
      }
      const cell = p['step'] ?? 20
      const out: Primitive[] = [...guides]
      for (let y = 0; y < S; y += cell) {
        for (let x = 0; x < S; x += cell) {
          const cw = Math.min(cell, S - x)
          const ch = Math.min(cell, S - y)
          out.push(...cellFillPrimitives({ x, y, w: cw, h: ch, shape: fillShape, size: sizeWide }))
        }
      }
      return out
    },
  },
  {
    id: 'rounded',
    name: 'Rounded corners',
    family: 'round',
    hint: 'A circle on every crossing, so any square corner can be rounded.',
    params: [pStep(30), pRadius(15)],
    build: (p) => {
      const step = p['step'] ?? 30
      const r = p['radius'] ?? step / 2
      const out: Primitive[] = squares(step)
      for (let y = 0; y <= S; y += step)
        for (let x = 0; x <= S; x += step) out.push(circle(x, y, r))
      return out
    },
  },
  {
    id: 'stencil',
    name: 'Stencil',
    family: 'round',
    hint: 'Circles on the crossings and in the squares. Rounded letterforms.',
    params: [pStep(30), pRadius(15)],
    build: (p) => {
      const step = p['step'] ?? 30
      const r = p['radius'] ?? step / 2
      const out: Primitive[] = squares(step)
      for (let y = 0; y <= S; y += step)
        for (let x = 0; x <= S; x += step) out.push(circle(x, y, r))
      for (let y = step / 2; y < S; y += step)
        for (let x = step / 2; x < S; x += step) out.push(circle(x, y, r))
      return out
    },
  },
  {
    id: 'quatrefoil',
    name: 'Quatrefoil',
    family: 'round',
    hint: 'Overlapping circles that leave four-petal flowers.',
    params: [pStep(30), pRadius(15 * Math.SQRT2)],
    build: (p) => {
      const step = p['step'] ?? 30
      const r = p['radius'] ?? (step / 2) * Math.SQRT2
      const out: Primitive[] = squares(step, step / 2)
      for (let y = 0; y <= S; y += step)
        for (let x = 0; x <= S; x += step) out.push(circle(x, y, r))
      return out
    },
  },
  {
    id: 'flower',
    name: 'Flower of life',
    family: 'round',
    hint: 'Circles on a triangle lattice. Petals, leaves and knots.',
    params: [pStep(30)],
    build: (p) => {
      const a = p['step'] ?? 30
      const h = (a * SQRT3) / 2
      const out: Primitive[] = []
      for (let j = -6; j <= 6; j++) {
        for (let i = -6; i <= 6; i++) {
          const x = C + i * a + (j % 2 !== 0 ? a / 2 : 0)
          const y = C + j * h
          if (x < -a || x > S + a || y < -a || y > S + a) continue
          out.push(circle(x, y, a))
        }
      }
      return out
    },
  },
  {
    id: 'scales',
    name: 'Scales',
    family: 'round',
    hint: 'Staggered rows of circles. Waves, scales and scallops.',
    params: [pStep(15), pRadius(15)],
    build: (p) => {
      const step = p['step'] ?? 15
      const r = p['radius'] ?? step
      const out: Primitive[] = []
      const rows = Math.ceil(S / step) + 1
      for (let j = 0; j <= rows; j++) {
        for (let x = j % 2 ? step : 0; x <= S; x += step * 2) out.push(circle(x, j * step, r))
      }
      return out
    },
  },
  {
    id: 'dial',
    name: 'Dial',
    family: 'radial',
    hint: 'Rings and spokes from the centre. Badges, suns and gauges.',
    params: [pStep(15), pCount(11), pSpokes(12)],
    build: (p) => {
      const step = p['step'] ?? 15
      const count = Math.round(p['count'] ?? 11)
      const spokes = Math.round(p['spokes'] ?? 12)
      const deg = 180 / spokes
      return [
        ...rings(C, C, step, count),
        ...Array.from({ length: spokes }, (_, k) => through(C, C, k * deg)),
      ]
    },
  },
  {
    id: 'target',
    name: 'Target',
    family: 'radial',
    hint: 'Rings over a square grid.',
    params: [
      pStep(30),
      {
        id: 'ringStep',
        labelKey: 'arrangement.param.ringStep',
        min: 5,
        max: 80,
        step: 1,
        default: 15,
      },
      pCount(11),
    ],
    build: (p) => [
      ...squares(p['step'] ?? 30),
      ...rings(C, C, p['ringStep'] ?? 15, Math.round(p['count'] ?? 11)),
    ],
  },
  {
    id: 'compass',
    name: 'Compass',
    family: 'radial',
    hint: 'Crossed squares with rings. Stars and compass roses.',
    params: [pStep(30), pRadius(30), pCount(5)],
    build: (p) => [
      ...crossed(p['step'] ?? 30),
      ...rings(C, C, p['radius'] ?? 30, Math.round(p['count'] ?? 5)),
    ],
  },
  {
    id: 'halo',
    name: 'Triangle halo',
    family: 'radial',
    hint: 'Triangles with rings through the lattice points.',
    params: [pStep(30), pCount(3)],
    build: (p) => {
      const side = p['step'] ?? 30
      return [...triangleLines(side), ...rings(C, C, side * SQRT3, Math.round(p['count'] ?? 3))]
    },
  },
  {
    id: 'two-centres',
    name: 'Two centres',
    family: 'radial',
    hint: 'Two sets of rings. Lenses, eyes and interlocking loops.',
    params: [pStep(20), pCount(12)],
    build: (p) => {
      const step = p['step'] ?? 20
      const count = Math.round(p['count'] ?? 12)
      return [
        seg(0, C, S, C),
        seg(C, 0, C, S),
        ...rings(60, C, step, count),
        ...rings(180, C, step, count),
      ]
    },
  },
  {
    id: 'three-centres',
    name: 'Three centres',
    family: 'radial',
    hint: 'Three sets of rings around the centre. Trefoils and knots.',
    params: [pStep(30), pCount(7)],
    build: (p) => {
      const step = p['step'] ?? 30
      const count = Math.round(p['count'] ?? 7)
      const d = 60 / SQRT3
      return [
        ...rings(C, C - d, step, count),
        ...rings(C - 30, C + d / 2, step, count),
        ...rings(C + 30, C + d / 2, step, count),
      ]
    },
  },
  {
    id: 'golden',
    name: 'Golden',
    family: 'radial',
    hint: 'Lines at golden-ratio divisions with the circles they imply.',
    params: [pCount(5)],
    build: (p) => {
      const phi = (1 + Math.sqrt(5)) / 2
      const levels = Math.round(p['count'] ?? 5)
      const out: Primitive[] = [through(C, C, 45), through(C, C, 135)]
      for (let k = 2; k <= levels; k++) {
        const pos = S / phi ** k
        out.push(
          seg(pos, 0, pos, S),
          seg(S - pos, 0, S - pos, S),
          seg(0, pos, S, pos),
          seg(0, S - pos, S, S - pos),
        )
        out.push(circle(C, C, C - pos))
      }
      return out
    },
  },
  {
    id: 'fan',
    name: 'Fan',
    family: 'radial',
    hint: 'Spokes and arcs from the bottom edge. Shells, sunrises and fans.',
    params: [pStep(20), pCount(13), pSpokes(17)],
    build: (p) => {
      const step = p['step'] ?? 20
      const count = Math.round(p['count'] ?? 13)
      const spokes = Math.round(p['spokes'] ?? 17)
      return [
        ...rings(C, S, step, count),
        ...Array.from({ length: spokes }, (_, k) => through(C, S, (k + 1) * (180 / (spokes + 1)))),
      ]
    },
  },
]

export function gridById(id: string): GridDef {
  return GRIDS.find((g) => g.id === id) ?? GRIDS[0]!
}

/** Resolve and clamp params for a library grid id. */
export function paramsForGrid(id: string, raw?: GridParams): GridParams {
  return resolveParams(gridById(id).params, raw)
}

export function defaultsForGrid(id: string): GridParams {
  return defaultParams(gridById(id).params)
}

/** Build guide primitives for a library grid with optional overrides. */
export function buildGrid(id: string, raw?: GridParams): Primitive[] {
  const def = gridById(id)
  return def.build(paramsForGrid(id, raw))
}
