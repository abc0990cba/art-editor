/**
 * Paint styles for construction-grid faces: styles act on the **boundary of the painted region**
 * (union silhouette), never as per-face pixel chips. Metaball seeds face centres (lattice parity);
 * outline/pixels fillet the union perimeter with acute-tip clamping so rhomb cells stay geometric.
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

interface Pt {
  x: number
  y: number
}

/** Drop near-collinear vertices so shared-edge samples don't leave spurious silhouette kinks. */
function simplifyNearCollinear(raw: Pt[], eps = 1e-4): Pt[] {
  if (raw.length < 3) return raw.slice()
  const out: Pt[] = []
  const n = raw.length
  for (let i = 0; i < n; i++) {
    const a = raw[(i - 1 + n) % n]!
    const b = raw[i]!
    const c = raw[(i + 1) % n]!
    const d1x = b.x - a.x
    const d1y = b.y - a.y
    const d2x = c.x - b.x
    const d2y = c.y - b.y
    const cross = d1x * d2y - d1y * d2x
    const scale = Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)
    if (scale > 1e-12 && Math.abs(cross) > eps * scale) out.push(b)
  }
  return out.length >= 3 ? out : raw.slice()
}

/** Median of each painted face's min corner-run — stable pitch for rhomb / custom grids. */
function facePitch(arr: Arrangement, ids: readonly number[]): number {
  const runs: number[] = []
  for (const id of ids) {
    const face = arr.faces[id]
    const ring = face?.rings[0]
    if (!ring || ring.length < 6) continue
    const pts: Pt[] = []
    for (let i = 0; i + 1 < ring.length; i += 2) pts.push({ x: ring[i]!, y: ring[i + 1]! })
    const run = minCornerRun(pts)
    if (run > 1e-6) runs.push(run)
  }
  if (runs.length === 0) return 1
  runs.sort((a, b) => a - b)
  return runs[Math.floor(runs.length / 2)]!
}

function exactSilhouettePath(
  arr: Arrangement,
  ids: number[],
  fillet: { convex: number; concave: number },
  chamfer: boolean,
): string {
  if (fillet.convex <= 0 && fillet.concave <= 0) return arr.merge(ids)
  const pitch = facePitch(arr, ids)
  let d = ''
  for (const loop of arr.mergeLoops(ids)) {
    if (loop.length < 3) continue
    d += emitFilletPath(
      [simplifyNearCollinear(loop)],
      fillet.convex * pitch,
      fillet.concave * pitch,
      chamfer,
      { capArcRadius: true },
    )
  }
  return d
}

/** Fillet the union silhouette of `ids` (edge merge or corner-connected raster). */
function silhouettePath(
  doc: Doc,
  arr: Arrangement,
  ids: number[],
  boardSize: number,
  fillet: { convex: number; concave: number },
): string {
  const chamfer = doc.style.cornerStyle === 'chamfer'
  if (doc.connectivity === 'edge') {
    return exactSilhouettePath(arr, ids, fillet, chamfer)
  }
  return connectedOutlinePath(doc, arr, ids, boardSize, fillet)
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

/**
 * Metaball kernels at each painted face centre (same model as non-square lattices), plus optional
 * corner-junction kernels — never dense rim samples that warp every cell edge.
 */
function faceCenterSources(
  doc: Doc,
  arr: Arrangement,
  ids: number[],
  color: number,
): MetaballSource[] {
  const sources: MetaballSource[] = []
  for (const id of ids) {
    const face = arr.faces[id]
    if (!face) continue
    const ring = face.rings[0]
    if (!ring || ring.length < 6) continue
    const pts: Pt[] = []
    for (let i = 0; i + 1 < ring.length; i += 2) pts.push({ x: ring[i]!, y: ring[i + 1]! })
    const run = minCornerRun(pts)
    sources.push({
      x: face.point[0],
      y: face.point[1],
      v: color,
      r: Math.sqrt(Math.max(1e-3, run)),
    })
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
    const sources = faceCenterSources(doc, arr, ids, color)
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
  const pitch = facePitch(arr, ids)
  const loops = arr.mergeLoops(ids)
  let front = ''
  for (const loop of loops) {
    if (loop.length < 3) continue
    front += emitFilletPath(
      [loop],
      doc.style.convexRadius * pitch,
      doc.style.concaveRadius * pitch,
      chamfer,
      { capArcRadius: true },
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
    bodyD += emitFilletPath(
      [shifted],
      doc.style.convexRadius * pitch,
      doc.style.concaveRadius * pitch,
      chamfer,
      { capArcRadius: true },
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
