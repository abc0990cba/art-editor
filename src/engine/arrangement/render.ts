/** Geometry + overlay paths for arrangement documents. */

import type { StyledPath } from '../geometry/types.ts'
import type { GuideRole, Primitive } from './geometry.ts'
import { guidesForLayer, arrangementFor } from './overlay.ts'
import { boardSizeOf, visibleLayer, type ArrangementSpec } from './spec.ts'

/** Per-colour merged outlines for one basis + dense or sparse face fills. */
function geometryForBasis(
  basis: ArrangementSpec['basis'],
  boardSize: number,
  faceColor: (faceId: number) => number,
  palette: readonly string[],
): StyledPath[] {
  const arr = arrangementFor(basis, boardSize)
  const byColor = new Map<number, number[]>()
  for (let i = 0; i < arr.faces.length; i++) {
    const v = faceColor(i)
    if (v <= 0) continue
    const list = byColor.get(v) ?? []
    list.push(i)
    byColor.set(v, list)
  }
  const paths: StyledPath[] = []
  for (const [v, ids] of byColor) {
    const color = palette[v - 1]
    if (!color || ids.length === 0) continue
    const d = arr.merge(ids)
    if (d) paths.push({ d, fill: color })
  }
  return paths
}

/**
 * Inactive grid layers under the live buffer. Each construction-grid type keeps its own basis —
 * switching types never remeshes across layers.
 */
export function arrangementBuildGeometry(
  spec: ArrangementSpec,
  cells: Uint16Array,
  palette: readonly string[],
): StyledPath[] {
  const size = boardSizeOf(spec)
  const paths: StyledPath[] = []
  for (const layer of spec.gridLayers ?? []) {
    if (layer.gridId === spec.gridId) continue
    paths.push(
      ...geometryForBasis(
        layer.basis,
        size,
        (id) => {
          const raw = layer.cells[id]
          if (raw === undefined) return 0
          const n = Number(raw)
          return Number.isFinite(n) && n > 0 ? n : 0
        },
        palette,
      ),
    )
  }
  paths.push(...geometryForBasis(spec.basis, size, (id) => cells[id] ?? 0, palette))
  return paths
}

/** Stroke path for construction guides (segments + circle outlines). */
export function arrangementOverlayPath(guides: readonly Primitive[]): string {
  const parts: string[] = []
  for (const g of guides) {
    if (g.kind === 'seg') {
      parts.push(`M${g.x1} ${g.y1}L${g.x2} ${g.y2}`)
    } else {
      const { cx, cy, r } = g
      parts.push(`M${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}`)
    }
  }
  return parts.join('')
}

export interface ArrangementOverlayGroups {
  tracks: Primitive[]
  corners: Primitive[]
  centers: Primitive[]
}

/**
 * Split the visible grid's guides by role for multi-tone overlay strokes. Uses scaled library
 * guides so role tags survive and match the project board.
 */
export function arrangementOverlayGroups(spec: ArrangementSpec): ArrangementOverlayGroups {
  const layer = visibleLayer(spec)
  const all = guidesForLayer(layer, boardSizeOf(spec))
  const tracks: Primitive[] = []
  const corners: Primitive[] = []
  const centers: Primitive[] = []
  for (const g of all) {
    const role: GuideRole | undefined = g.role
    if (role === 'corner') corners.push(g)
    else if (role === 'center') centers.push(g)
    else tracks.push(g)
  }
  return { tracks, corners, centers }
}

/** SVG path strings for the three overlay tones (empty string when a group has no guides). */
export function arrangementOverlayPaths(spec: ArrangementSpec): {
  tracks: string
  corners: string
  centers: string
} {
  const g = arrangementOverlayGroups(spec)
  return {
    tracks: arrangementOverlayPath(g.tracks),
    corners: arrangementOverlayPath(g.corners),
    centers: arrangementOverlayPath(g.centers),
  }
}
