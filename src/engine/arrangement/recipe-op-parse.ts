/** Parse recipe layer ops from JSON (unknown ops → null for forward-compat). */
import { BOARD } from './geometry.ts'
import { isRecipeOpSym } from './recipe-op-xform.ts'
import type { RecipeOp, RecipeStampOp } from './recipe-ops.ts'

const S = BOARD
const C = S / 2

function finite(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

function withMeta(base: RecipeOp, o: Record<string, unknown>): RecipeOp {
  const next: RecipeOp = {
    ...base,
    ...pickNum(o, 'opacity'),
    ...pickNum(o, 'rotation'),
    ...pickNum(o, 'scale'),
    ...pickNum(o, 'shiftX'),
    ...pickNum(o, 'shiftY'),
    ...pickNum(o, 'folds'),
  }
  if (isRecipeOpSym(o['sym'])) next.sym = o['sym']
  if (typeof o['label'] === 'string' && o['label'].trim()) {
    next.label = o['label'].trim().slice(0, 32)
  }
  return next
}

/** Spread optional numeric field when present. */
function pickNum(o: Record<string, unknown>, key: string): Record<string, number> {
  const v = o[key]
  if (typeof v === 'number') return { [key]: v }
  return {}
}

function parsePolyPoints(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw)) return null
  const points: [number, number][] = []
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue
    const x = Number(pt[0])
    const y = Number(pt[1])
    if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y])
  }
  return points.length >= 2 ? points : null
}

function parseSegStamp(o: Record<string, unknown>, label?: string): RecipeStampOp {
  return {
    op: 'seg',
    x1: finite(o['x1'], 0),
    y1: finite(o['y1'], 0),
    x2: finite(o['x2'], S),
    y2: finite(o['y2'], S),
    ...(label ? { label } : {}),
  }
}

function parseCircleStamp(o: Record<string, unknown>, label?: string): RecipeStampOp {
  return {
    op: 'circle',
    cx: finite(o['cx'], C),
    cy: finite(o['cy'], C),
    r: finite(o['r'], 20),
    ...(label ? { label } : {}),
  }
}

function stampLabel(o: Record<string, unknown>): string | undefined {
  return typeof o['label'] === 'string' ? o['label'].slice(0, 32) : undefined
}

function parseStamp(raw: unknown): RecipeStampOp | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const op = o['op']
  const label = stampLabel(o)
  if (op === 'seg') return parseSegStamp(o, label)
  if (op === 'circle') return parseCircleStamp(o, label)
  if (op === 'poly') {
    const points = parsePolyPoints(o['points'])
    if (!points) return null
    return { op: 'poly', points, ...(label ? { label } : {}) }
  }
  if (op === 'spokes') {
    return {
      op: 'spokes',
      ...pickNum(o, 'count'),
      ...pickNum(o, 'cx'),
      ...pickNum(o, 'cy'),
      ...(label ? { label } : {}),
    }
  }
  if (op === 'rings') {
    return {
      op: 'rings',
      ...pickNum(o, 'cx'),
      ...pickNum(o, 'cy'),
      ...pickNum(o, 'step'),
      ...pickNum(o, 'count'),
      ...(label ? { label } : {}),
    }
  }
  return null
}

type OpParser = (o: Record<string, unknown>) => RecipeOp | null

const OP_PARSERS: Record<string, OpParser> = {
  orthoTracks: (o) =>
    withMeta(
      {
        op: 'orthoTracks',
        ...pickNum(o, 'step'),
        ...pickNum(o, 'alt'),
        ...pickNum(o, 'wide'),
        ...pickNum(o, 'gutter'),
      },
      o,
    ),
  cellFills: (o) =>
    withMeta(
      {
        op: 'cellFills',
        ...pickNum(o, 'step'),
        ...pickNum(o, 'alt'),
        ...pickNum(o, 'wide'),
        ...pickNum(o, 'gutter'),
        ...pickNum(o, 'inner'),
        ...pickNum(o, 'corner'),
      },
      o,
    ),
  squares: (o) => withMeta({ op: 'squares', ...pickNum(o, 'step') }, o),
  parallels: (o) => {
    if (typeof o['angle'] !== 'number') return null
    return withMeta({ op: 'parallels', angle: o['angle'], ...pickNum(o, 'step') }, o)
  },
  spokes: (o) =>
    withMeta({ op: 'spokes', ...pickNum(o, 'count'), ...pickNum(o, 'cx'), ...pickNum(o, 'cy') }, o),
  rings: (o) =>
    withMeta(
      {
        op: 'rings',
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
        ...pickNum(o, 'step'),
        ...pickNum(o, 'count'),
      },
      o,
    ),
  seg: (o) => withMeta(parseSegStamp(o) as RecipeOp, o),
  circle: (o) => withMeta(parseCircleStamp(o) as RecipeOp, o),
  poly: (o) => {
    const points = parsePolyPoints(o['points'])
    if (!points) return null
    return withMeta({ op: 'poly', points }, o)
  },
  hexLattice: (o) => withMeta({ op: 'hexLattice', ...pickNum(o, 'step') }, o),
  arrayRect: (o) => {
    const stamp = parseStamp(o['stamp'])
    if (!stamp) return null
    return withMeta(
      {
        op: 'arrayRect',
        cols: Math.max(1, Math.round(finite(o['cols'], 3))),
        rows: Math.max(1, Math.round(finite(o['rows'], 3))),
        pitchX: finite(o['pitchX'], 40),
        pitchY: finite(o['pitchY'], 40),
        ...pickNum(o, 'ox'),
        ...pickNum(o, 'oy'),
        stamp,
      },
      o,
    )
  },
  arrayRadial: (o) => {
    const stamp = parseStamp(o['stamp'])
    if (!stamp) return null
    return withMeta(
      {
        op: 'arrayRadial',
        count: Math.max(1, Math.round(finite(o['count'], 6))),
        radius: finite(o['radius'], 60),
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
        ...pickNum(o, 'phase'),
        stamp,
      },
      o,
    )
  },
  wave: (o) =>
    withMeta(
      {
        op: 'wave',
        amplitude: finite(o['amplitude'], 18),
        wavelength: finite(o['wavelength'], 60),
        ...pickNum(o, 'angle'),
        ...pickNum(o, 'count'),
        ...pickNum(o, 'phase'),
        ...pickNum(o, 'step'),
      },
      o,
    ),
  spiral: (o) =>
    withMeta(
      {
        op: 'spiral',
        turns: finite(o['turns'], 4),
        spacing: finite(o['spacing'], 12),
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
        ...pickNum(o, 'phase'),
      },
      o,
    ),
  rose: (o) =>
    withMeta(
      {
        op: 'rose',
        petals: Math.max(2, Math.round(finite(o['petals'], 5))),
        radius: finite(o['radius'], 90),
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
      },
      o,
    ),
  star: (o) =>
    withMeta(
      {
        op: 'star',
        points: Math.max(3, Math.round(finite(o['points'], 5))),
        rOuter: finite(o['rOuter'], 90),
        rInner: finite(o['rInner'], 40),
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
      },
      o,
    ),
  arcs: (o) =>
    withMeta(
      {
        op: 'arcs',
        count: Math.max(1, Math.round(finite(o['count'], 5))),
        step: finite(o['step'], 18),
        sweep: finite(o['sweep'], 270),
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
        ...pickNum(o, 'phase'),
      },
      o,
    ),
  diamond: (o) => withMeta({ op: 'diamond', ...pickNum(o, 'step') }, o),
  triLattice: (o) => withMeta({ op: 'triLattice', ...pickNum(o, 'step') }, o),
}

/** Parse one layer op from JSON; unknown ops → null. */
export function parseRecipeOp(raw: unknown): RecipeOp | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const op = o['op']
  if (typeof op !== 'string') return null
  const parser = OP_PARSERS[op]
  return parser ? parser(o) : null
}
