/** Geometry + overlay paths for arrangement documents. */

import type { StyledPath } from '../geometry/types.ts'
import type { Primitive } from './geometry.ts'
import { arrangementFor } from './overlay.ts'
import type { ArrangementSpec } from './spec.ts'

/** Per-colour merged outlines of filled basis pieces. */
export function arrangementBuildGeometry(
  spec: ArrangementSpec,
  cells: Uint16Array,
  palette: readonly string[],
): StyledPath[] {
  const arr = arrangementFor(spec.basis)
  const byColor = new Map<number, number[]>()
  for (let i = 0; i < arr.faces.length; i++) {
    const v = cells[i] ?? 0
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
