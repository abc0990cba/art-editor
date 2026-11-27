/**
 * Recipe layer op types, labels, and author defaults for the Grid Author element stack. Coords are
 * reference BOARD units (scaled to project boardSize at runtime).
 */
import { BOARD } from './geometry.ts'
import type { RecipeOpMeta, RecipeOpSym } from './recipe-op-xform.ts'

export { buildOpPrimitives } from './recipe-op-build.ts'
export { parseRecipeOp } from './recipe-op-parse.ts'
export {
  RECIPE_OP_SYM_MODES,
  applyRecipeOpXform,
  type RecipeOpMeta,
  type RecipeOpSym,
} from './recipe-op-xform.ts'

const C = BOARD / 2

export type RecipeOpKind =
  | 'orthoTracks'
  | 'cellFills'
  | 'squares'
  | 'parallels'
  | 'spokes'
  | 'rings'
  | 'seg'
  | 'circle'
  | 'poly'
  | 'hexLattice'
  | 'arrayRect'
  | 'arrayRadial'
  | 'wave'
  | 'spiral'
  | 'rose'
  | 'star'
  | 'arcs'
  | 'diamond'
  | 'triLattice'

/** Stamp used inside array ops (no nested arrays). */
export type RecipeStampOp =
  | { op: 'seg'; x1: number; y1: number; x2: number; y2: number; label?: string }
  | { op: 'circle'; cx: number; cy: number; r: number; label?: string }
  | { op: 'poly'; points: [number, number][]; label?: string }
  | { op: 'spokes'; count?: number; cx?: number; cy?: number; label?: string }
  | { op: 'rings'; cx?: number; cy?: number; step?: number; count?: number; label?: string }

type Body =
  | { op: 'orthoTracks'; step?: number; alt?: number; wide?: number; gutter?: number }
  | {
      op: 'cellFills'
      step?: number
      alt?: number
      wide?: number
      gutter?: number
      inner?: number
      corner?: number
    }
  | { op: 'squares'; step?: number }
  | { op: 'parallels'; angle: number; step?: number }
  | { op: 'spokes'; count?: number; cx?: number; cy?: number }
  | { op: 'rings'; cx?: number; cy?: number; step?: number; count?: number }
  | { op: 'seg'; x1: number; y1: number; x2: number; y2: number }
  | { op: 'circle'; cx: number; cy: number; r: number }
  | { op: 'poly'; points: [number, number][] }
  | { op: 'hexLattice'; step?: number }
  | {
      op: 'arrayRect'
      cols: number
      rows: number
      pitchX: number
      pitchY: number
      ox?: number
      oy?: number
      stamp: RecipeStampOp
    }
  | {
      op: 'arrayRadial'
      count: number
      radius: number
      cx?: number
      cy?: number
      phase?: number
      stamp: RecipeStampOp
    }
  | {
      op: 'wave'
      amplitude: number
      wavelength: number
      angle?: number
      count?: number
      phase?: number
      step?: number
    }
  | {
      op: 'spiral'
      turns: number
      spacing: number
      cx?: number
      cy?: number
      phase?: number
    }
  | { op: 'rose'; petals: number; radius: number; cx?: number; cy?: number }
  | {
      op: 'star'
      points: number
      rOuter: number
      rInner: number
      cx?: number
      cy?: number
    }
  | {
      op: 'arcs'
      count: number
      step: number
      sweep: number
      cx?: number
      cy?: number
      phase?: number
    }
  | { op: 'diamond'; step?: number }
  | { op: 'triLattice'; step?: number }

export type RecipeOp = Body & RecipeOpMeta

export const RECIPE_OP_KINDS: readonly RecipeOpKind[] = [
  'orthoTracks',
  'cellFills',
  'squares',
  'parallels',
  'spokes',
  'rings',
  'seg',
  'circle',
  'poly',
  'hexLattice',
  'arrayRect',
  'arrayRadial',
  'wave',
  'spiral',
  'rose',
  'star',
  'arcs',
  'diamond',
  'triLattice',
]

const KIND_LABEL: Record<RecipeOpKind, string> = {
  orthoTracks: 'Ortho tracks',
  cellFills: 'Cell fills',
  squares: 'Square grid',
  parallels: 'Parallels',
  spokes: 'Spokes',
  rings: 'Rings',
  seg: 'Segment',
  circle: 'Circle',
  poly: 'Polygon',
  hexLattice: 'Hex lattice',
  arrayRect: 'Rect array',
  arrayRadial: 'Radial array',
  wave: 'Sine wave',
  spiral: 'Spiral',
  rose: 'Rose curve',
  star: 'Star',
  arcs: 'Arc rings',
  diamond: 'Diamond lattice',
  triLattice: 'Triangle lattice',
}

export function recipeOpKindLabel(kind: RecipeOpKind): string {
  return KIND_LABEL[kind]
}

export function recipeOpLabel(op: RecipeOp): string {
  if (op.label?.trim()) return op.label.trim()
  if (op.op === 'parallels') return `Parallels ${op.angle}°`
  return KIND_LABEL[op.op] ?? 'Element'
}

/** Fresh default element for the Grid Author add menu. */
export function defaultRecipeOp(kind: RecipeOpKind): RecipeOp {
  const meta: RecipeOpMeta = {
    opacity: 1,
    rotation: 0,
    scale: 1,
    shiftX: 0,
    shiftY: 0,
    sym: 'none' as RecipeOpSym,
  }
  switch (kind) {
    case 'orthoTracks':
      return { ...meta, op: 'orthoTracks', step: 20, alt: 0 }
    case 'cellFills':
      return { ...meta, op: 'cellFills', step: 30, inner: 0.7, corner: 6 }
    case 'squares':
      return { ...meta, op: 'squares', step: 20 }
    case 'parallels':
      return { ...meta, op: 'parallels', angle: 45, step: 15 }
    case 'spokes':
      return { ...meta, op: 'spokes', count: 12, cx: C, cy: C }
    case 'rings':
      return { ...meta, op: 'rings', cx: C, cy: C, step: 15, count: 6 }
    case 'seg':
      return { ...meta, op: 'seg', x1: 40, y1: 40, x2: 200, y2: 200 }
    case 'circle':
      return { ...meta, op: 'circle', cx: C, cy: C, r: 40 }
    case 'poly':
      return {
        ...meta,
        op: 'poly',
        points: [
          [C, 40],
          [200, 180],
          [40, 180],
        ],
      }
    case 'hexLattice':
      return { ...meta, op: 'hexLattice', step: 24 }
    case 'arrayRect':
      return {
        ...meta,
        op: 'arrayRect',
        cols: 3,
        rows: 3,
        pitchX: 50,
        pitchY: 50,
        ox: 40,
        oy: 40,
        stamp: { op: 'circle', cx: C, cy: C, r: 12 },
      }
    case 'arrayRadial':
      return {
        ...meta,
        op: 'arrayRadial',
        count: 8,
        radius: 70,
        cx: C,
        cy: C,
        phase: 0,
        stamp: { op: 'circle', cx: C, cy: C, r: 10 },
      }
    case 'wave':
      return {
        ...meta,
        op: 'wave',
        amplitude: 18,
        wavelength: 60,
        angle: 0,
        count: 5,
        phase: 0,
        step: 28,
      }
    case 'spiral':
      return { ...meta, op: 'spiral', turns: 4, spacing: 12, cx: C, cy: C, phase: 0 }
    case 'rose':
      return { ...meta, op: 'rose', petals: 5, radius: 90, cx: C, cy: C }
    case 'star':
      return { ...meta, op: 'star', points: 5, rOuter: 90, rInner: 40, cx: C, cy: C }
    case 'arcs':
      return { ...meta, op: 'arcs', count: 5, step: 18, sweep: 270, cx: C, cy: C, phase: -45 }
    case 'diamond':
      return { ...meta, op: 'diamond', step: 20 }
    case 'triLattice':
      return { ...meta, op: 'triLattice', step: 22 }
    default:
      return { ...meta, op: 'squares', step: 20 }
  }
}
