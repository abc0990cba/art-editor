/**
 * Recipe layer op types, labels, and author defaults for the Grid Author element stack. Coords are
 * reference BOARD units (scaled to project boardSize at runtime).
 */
import { BOARD } from './geometry.ts'

export { buildOpPrimitives } from './recipe-op-build.ts'
export { parseRecipeOp } from './recipe-op-parse.ts'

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

/** Stamp used inside array ops (no nested arrays). */
export type RecipeStampOp =
  | { op: 'seg'; x1: number; y1: number; x2: number; y2: number; label?: string }
  | { op: 'circle'; cx: number; cy: number; r: number; label?: string }
  | { op: 'poly'; points: [number, number][]; label?: string }
  | { op: 'spokes'; count?: number; cx?: number; cy?: number; label?: string }
  | { op: 'rings'; cx?: number; cy?: number; step?: number; count?: number; label?: string }

export type RecipeOp =
  | {
      op: 'orthoTracks'
      label?: string
      step?: number
      alt?: number
      wide?: number
      gutter?: number
    }
  | {
      op: 'cellFills'
      label?: string
      step?: number
      alt?: number
      wide?: number
      gutter?: number
      inner?: number
      corner?: number
    }
  | { op: 'squares'; label?: string; step?: number }
  | { op: 'parallels'; angle: number; label?: string; step?: number }
  | { op: 'spokes'; count?: number; label?: string; cx?: number; cy?: number }
  | { op: 'rings'; cx?: number; cy?: number; label?: string; step?: number; count?: number }
  | { op: 'seg'; x1: number; y1: number; x2: number; y2: number; label?: string }
  | { op: 'circle'; cx: number; cy: number; r: number; label?: string }
  | { op: 'poly'; points: [number, number][]; label?: string }
  | { op: 'hexLattice'; label?: string; step?: number }
  | {
      op: 'arrayRect'
      cols: number
      rows: number
      pitchX: number
      pitchY: number
      ox?: number
      oy?: number
      stamp: RecipeStampOp
      label?: string
    }
  | {
      op: 'arrayRadial'
      count: number
      radius: number
      cx?: number
      cy?: number
      phase?: number
      stamp: RecipeStampOp
      label?: string
    }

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
]

export function recipeOpLabel(op: RecipeOp): string {
  if (op.label?.trim()) return op.label.trim()
  switch (op.op) {
    case 'orthoTracks':
      return 'Ortho tracks'
    case 'cellFills':
      return 'Cell fills'
    case 'squares':
      return 'Square grid'
    case 'parallels':
      return `Parallels ${op.angle}°`
    case 'spokes':
      return 'Spokes'
    case 'rings':
      return 'Rings'
    case 'seg':
      return 'Segment'
    case 'circle':
      return 'Circle'
    case 'poly':
      return 'Polygon'
    case 'hexLattice':
      return 'Hex lattice'
    case 'arrayRect':
      return 'Rect array'
    case 'arrayRadial':
      return 'Radial array'
    default:
      return 'Element'
  }
}

/** Fresh default element for the Grid Author add menu. */
export function defaultRecipeOp(kind: RecipeOpKind): RecipeOp {
  switch (kind) {
    case 'orthoTracks':
      return { op: 'orthoTracks', step: 20, alt: 0 }
    case 'cellFills':
      return { op: 'cellFills', step: 30, inner: 0.7, corner: 6 }
    case 'squares':
      return { op: 'squares', step: 20 }
    case 'parallels':
      return { op: 'parallels', angle: 45, step: 15 }
    case 'spokes':
      return { op: 'spokes', count: 12, cx: C, cy: C }
    case 'rings':
      return { op: 'rings', cx: C, cy: C, step: 15, count: 6 }
    case 'seg':
      return { op: 'seg', x1: 40, y1: 40, x2: 200, y2: 200 }
    case 'circle':
      return { op: 'circle', cx: C, cy: C, r: 40 }
    case 'poly':
      return {
        op: 'poly',
        points: [
          [C, 40],
          [200, 180],
          [40, 180],
        ],
      }
    case 'hexLattice':
      return { op: 'hexLattice', step: 24 }
    case 'arrayRect':
      return {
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
        op: 'arrayRadial',
        count: 8,
        radius: 70,
        cx: C,
        cy: C,
        phase: 0,
        stamp: { op: 'circle', cx: C, cy: C, r: 10 },
      }
    default:
      return { op: 'squares', step: 20 }
  }
}
