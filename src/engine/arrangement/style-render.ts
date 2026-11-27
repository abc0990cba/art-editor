/**
 * Paint styles for construction-grid faces: styles act on the **boundary of the painted region**
 * (union silhouette), never as per-face pixel chips. Segments stay solid fills; rounding / outline
 * / metaball / extrude reshape that perimeter.
 */
import type { Doc } from '../core/doc.ts'
import { cellColor } from '../core/doc.ts'
import {
  buildMetaballField,
  loopsToSmoothPath,
  metaballIso,
  traceMetaballLoops,
  type MetaballSource,
} from '../geometry/metaball-field.ts'
import { emitFilletPath } from '../geometry/outline.ts'
import { minCornerRun } from '../geometry/poly-path.ts'
import type { StyledPath } from '../geometry/types.ts'
import { connectedOutlinePath, connectivitySources } from './face-connect.util.ts'
import type { Arrangement } from './geometry.ts'

/** Fillet the union silhouette of `ids` (edge merge or corner-connected raster). */
function silhouettePath(
  doc: Doc,
  arr: Arrangement,
  ids: number[],
  boardSize: number,
  fillet: { convex: number; concave: number },
): string {
  if (doc.connectivity !== 'edge') {
    return connectedOutlinePath(doc, arr, ids, boardSize, fillet)
  }
  if (fillet.convex <= 0 && fillet.concave <= 0) return arr.merge(ids)
  const chamfer = doc.style.cornerStyle === 'chamfer'
  let d = ''
  for (const loop of arr.mergeLoops(ids)) {
    if (loop.length < 3) continue
    const run = minCornerRun(loop)
    d += emitFilletPath([loop], fillet.convex * run, fillet.concave * run, chamfer)
  }
  return d
}

/**
 * Pixels mode on arrangement = solid region fill with boundary rounding (`style.radius`), not one
 * chip per face.
 */
function regionPath(doc: Doc, arr: Arrangement, ids: number[], boardSize: number): string {
  const r = doc.style.radius
  return silhouettePath(doc, arr, ids, boardSize, { convex: r, concave: r })
}

function outlinePath(doc: Doc, arr: Arrangement, ids: number[], boardSize: number): string {
  return silhouettePath(doc, arr, ids, boardSize, {
    convex: doc.style.convexRadius,
    concave: doc.style.concaveRadius,
  })
}

/** Metaball kernels along the painted region's rim (boundary), plus corner-junction kernels. */
function rimSources(doc: Doc, arr: Arrangement, ids: number[], color: number): MetaballSource[] {
  const sources: MetaballSource[] = []
  const loops = arr.mergeLoops(ids)
  for (const loop of loops) {
    if (loop.length < 2) continue
    const run = minCornerRun(loop)
    const kern = Math.max(0.45, Math.sqrt(Math.max(1, run)) * 0.5)
    const spacing = Math.max(arr.size / 90, run * 0.2)
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!
      const b = loop[(i + 1) % loop.length]!
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < 1e-9) continue
      const n = Math.max(1, Math.ceil(len / spacing))
      for (let k = 0; k < n; k++) {
        const t = k / n
        sources.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, v: color, r: kern })
      }
    }
  }
  sources.push(...connectivitySources(arr, ids, color, doc.connectivity))
  return sources
}

function metaballPath(
  doc: Doc,
  arr: Arrangement,
  boardSize: number,
  groups: Map<number, number[]>,
  palette: readonly string[],
): StyledPath[] {
  const paths: StyledPath[] = []
  const step = Math.max(0.05, boardSize / 600)
  const emit = (ids: number[], color: number, fill: string) => {
    const sources = rimSources(doc, arr, ids, color)
    if (sources.length === 0) return
    const field = buildMetaballField({
      w: boardSize,
      h: boardSize,
      step,
      sources,
      capsules: [],
      take: () => true,
      strength: doc.metaball.strength,
      sub: 1,
      falloff: doc.metaball.falloff,
      squareEdges: false,
    })
    const loops = traceMetaballLoops(field, metaballIso(doc), false)
    const d = loopsToSmoothPath(loops, field.scale)
    if (d) paths.push({ d, fill })
  }
  if (doc.metaball.perColor) {
    for (const [v, ids] of groups) {
      const fill = palette[v - 1] ?? cellColor(doc, v) ?? '#888'
      emit(ids, v, fill)
    }
  } else {
    const all = [...groups.values()].flat()
    const first = all.length > 0 ? (groups.keys().next().value ?? 1) : 1
    const fill = palette[first - 1] ?? cellColor(doc, first) ?? '#888'
    emit(all, first, fill)
  }
  return paths
}

function darkenHex(hex: string, amount = 0.35): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = Number.parseInt(m[1]!, 16)
  const mix = (c: number) => Math.max(0, Math.min(255, Math.round(c * (1 - amount))))
  const r = mix((n >> 16) & 255)
  const g = mix((n >> 8) & 255)
  const b = mix(n & 255)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

function extrudePaths(doc: Doc, arr: Arrangement, ids: number[], fill: string): StyledPath[] {
  const chamfer = doc.style.cornerStyle === 'chamfer'
  const loops = arr.mergeLoops(ids)
  let front = ''
  for (const loop of loops) {
    if (loop.length < 3) continue
    const run = minCornerRun(loop)
    front += emitFilletPath(
      [loop],
      doc.style.convexRadius * run,
      doc.style.concaveRadius * run,
      chamfer,
    )
  }
  if (!front) return []
  const depth = Math.max(1, doc.extrude.depth) * (arr.size / 40)
  const dx = doc.extrude.dx * depth
  const dy = doc.extrude.dy * depth
  const bodyFill =
    doc.extrude.color > 0
      ? (doc.palette[doc.extrude.color - 1] ?? darkenHex(fill))
      : darkenHex(fill)
  let bodyD = ''
  for (const loop of loops) {
    if (loop.length < 3) continue
    const shifted = loop.map((p) => ({ x: p.x + dx, y: p.y + dy }))
    const run = minCornerRun(shifted)
    bodyD += emitFilletPath(
      [shifted],
      doc.style.convexRadius * run,
      doc.style.concaveRadius * run,
      chamfer,
    )
  }
  const out: StyledPath[] = []
  if (bodyD) out.push({ d: bodyD, fill: bodyFill })
  out.push({ d: front, fill })
  return out
}

/** Style-aware face fills for one colour group on an arrangement basis. */
export function styleGeometryForFaces(
  doc: Doc,
  arr: Arrangement,
  boardSize: number,
  groups: Map<number, number[]>,
  palette: readonly string[],
): StyledPath[] {
  if (doc.renderMode === 'metaball' || doc.renderMode === 'contour') {
    return metaballPath(doc, arr, boardSize, groups, palette)
  }
  const paths: StyledPath[] = []
  for (const [v, ids] of groups) {
    if (ids.length === 0) continue
    const fill = palette[v - 1] ?? cellColor(doc, v) ?? '#888'
    if (doc.renderMode === 'extrude') {
      paths.push(...extrudePaths(doc, arr, ids, fill))
      continue
    }
    if (doc.renderMode === 'outline') {
      const d = outlinePath(doc, arr, ids, boardSize)
      if (d) paths.push({ d, fill })
      continue
    }
    const d = regionPath(doc, arr, ids, boardSize)
    if (d) paths.push({ d, fill })
  }
  return paths
}
