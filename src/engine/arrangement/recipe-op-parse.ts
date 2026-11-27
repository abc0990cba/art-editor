/** Parse recipe layer ops from JSON (unknown ops → null for forward-compat). */
import { BOARD } from './geometry.ts'
import type { RecipeOp, RecipeStampOp } from './recipe-ops.ts'

const S = BOARD
const C = S / 2

function finite(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

function withLabel(base: RecipeOp, o: Record<string, unknown>): RecipeOp {
  if (typeof o['label'] === 'string' && o['label'].trim()) {
    return { ...base, label: o['label'].trim().slice(0, 32) }
  }
  return base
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
    withLabel(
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
    withLabel(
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
  squares: (o) => withLabel({ op: 'squares', ...pickNum(o, 'step') }, o),
  parallels: (o) => {
    if (typeof o['angle'] !== 'number') return null
    return withLabel({ op: 'parallels', angle: o['angle'], ...pickNum(o, 'step') }, o)
  },
  spokes: (o) =>
    withLabel(
      { op: 'spokes', ...pickNum(o, 'count'), ...pickNum(o, 'cx'), ...pickNum(o, 'cy') },
      o,
    ),
  rings: (o) =>
    withLabel(
      {
        op: 'rings',
        ...pickNum(o, 'cx'),
        ...pickNum(o, 'cy'),
        ...pickNum(o, 'step'),
        ...pickNum(o, 'count'),
      },
      o,
    ),
  seg: (o) => withLabel(parseSegStamp(o) as RecipeOp, o),
  circle: (o) => withLabel(parseCircleStamp(o) as RecipeOp, o),
  poly: (o) => {
    const points = parsePolyPoints(o['points'])
    if (!points) return null
    return withLabel({ op: 'poly', points }, o)
  },
  hexLattice: (o) => withLabel({ op: 'hexLattice', ...pickNum(o, 'step') }, o),
  arrayRect: (o) => {
    const stamp = parseStamp(o['stamp'])
    if (!stamp) return null
    return withLabel(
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
    return withLabel(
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
