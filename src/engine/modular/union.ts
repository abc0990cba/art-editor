import type { StyledPath } from '../geometry/types.ts'
import { framePath, modulePath } from './modules.ts'
import type { ModularGrid } from './slots.ts'

/**
 * Per-color compound paths: inner modules + outer frames (evenodd holes). Two independent paint
 * regions per face — gaps from inset/rounding are first-class ink.
 */
export function modularBuildGeometry(
  grid: ModularGrid,
  cells: Uint16Array,
  palette: readonly string[],
): StyledPath[] {
  const byColor = new Map<number, string[]>()
  const style = grid.spec.module
  const faceCount = grid.count
  const push = (v: number, d: string) => {
    if (v <= 0) return
    const list = byColor.get(v) ?? []
    list.push(d)
    byColor.set(v, list)
  }
  for (let i = 0; i < faceCount; i++) {
    const slot = grid.box(i)
    if (!slot) continue
    push(cells[i] ?? 0, modulePath(slot, style, grid.insetRef))
    push(cells[faceCount + i] ?? 0, framePath(slot, style, grid.insetRef))
  }
  const paths: StyledPath[] = []
  for (const [v, parts] of byColor) {
    const color = palette[v - 1]
    if (!color || parts.length === 0) continue
    paths.push({ d: parts.join(''), fill: color })
  }
  return paths
}
