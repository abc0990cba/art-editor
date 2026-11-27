/** Geometry + overlay paths for arrangement documents. */

import type { Doc } from '../core/doc.ts'
import { visibleObjs } from '../core/scene.ts'
import type { Staging, StyledPath } from '../geometry/types.ts'
import type { GuideRole, Primitive } from './geometry.ts'
import { arrangementFor, guidesForLayer } from './overlay.ts'
import { boardSizeOf, visibleLayer, type ArrangementSpec } from './spec.ts'
import { styleGeometryForFaces } from './style-render.ts'

function colorGroups(
  faceCount: number,
  faceColor: (faceId: number) => number,
): Map<number, number[]> {
  const byColor = new Map<number, number[]>()
  for (let i = 0; i < faceCount; i++) {
    const v = faceColor(i)
    if (v <= 0) continue
    const list = byColor.get(v) ?? []
    list.push(i)
    byColor.set(v, list)
  }
  return byColor
}

/** Per-colour styled fills for one basis + dense or sparse face fills. */
export function geometryForBasis(
  doc: Doc,
  basis: ArrangementSpec['basis'],
  boardSize: number,
  faceColor: (faceId: number) => number,
  palette: readonly string[],
): StyledPath[] {
  const arr = arrangementFor(basis, boardSize)
  const groups = colorGroups(arr.faces.length, faceColor)
  if (groups.size === 0) return []
  // plain fill when style is identity pixels with no rounding — still go through style path so
  // radius/size/modes always apply
  return styleGeometryForFaces(doc, arr, boardSize, groups, palette)
}

/**
 * Draw every visible scene layer with its own construction-grid binding. Live staging merges into
 * the active scene layer only.
 */
function layerFaceBuffer(
  layer: NonNullable<Doc['layers']>[number],
  faceCount: number,
  staging: Staging | undefined,
  inkLayerId: number | undefined,
): Uint16Array {
  const buf = new Uint16Array(faceCount)
  for (const obj of visibleObjs(layer)) {
    for (const [i, v] of obj.cells) {
      if (i >= 0 && i < faceCount && v > 0) buf[i] = v
    }
  }
  if (!staging?.cells || layer.id !== inkLayerId) return buf
  for (const [i, v] of staging.cells) {
    if (i < 0 || i >= faceCount) continue
    buf[i] = v === null || v === 0 ? 0 : v
  }
  return buf
}

export function arrangementBuildSceneGeometry(doc: Doc, staging?: Staging): StyledPath[] {
  const spec = doc.arrangement
  if (!spec) return []
  const size = boardSizeOf(spec)
  const palette = staging?.palette ?? doc.palette
  const layers = doc.layers
  if (!layers || layers.length === 0) {
    return arrangementBuildGeometry(doc, spec, doc.cells, palette)
  }

  const paths: StyledPath[] = []
  const inkLayerId = staging?.layerId ?? spec.activeSceneLayerId ?? layers.at(-1)?.id
  let drewBinding = false
  for (const layer of layers) {
    if (!layer.visible || !layer.arrangement) continue
    drewBinding = true
    const bind = layer.arrangement
    const faceCount = Math.max(1, arrangementFor(bind.basis, size).faces.length)
    const buf = layerFaceBuffer(layer, faceCount, staging, inkLayerId)
    paths.push(...geometryForBasis(doc, bind.basis, size, (id) => buf[id] ?? 0, palette))
  }
  if (!drewBinding) return arrangementBuildGeometry(doc, spec, doc.cells, palette)
  return paths
}

/**
 * Legacy / flat path: parked `gridLayers` under the live buffer. Prefer
 * `arrangementBuildSceneGeometry` when scene bindings exist.
 */
export function arrangementBuildGeometry(
  doc: Doc,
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
        doc,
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
  paths.push(...geometryForBasis(doc, spec.basis, size, (id) => cells[id] ?? 0, palette))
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
