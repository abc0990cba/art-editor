/**
 * Face adjacency for construction grids: edge neighbours vs vertex-only (corner) junctions, plus a
 * raster outline path that joins corner-touching faces like lattice connectivity.
 */
import type { Doc } from '../core/doc.ts'
import { marchingSquares, type Pt } from '../geometry/marching-squares.ts'
import type { MetaballSource } from '../geometry/metaball-field.ts'
import { emitFilletPath } from '../geometry/outline.ts'
import { minCornerRun } from '../geometry/poly-path.ts'
import type { Arrangement, Face } from './geometry.ts'

const SNAP = 1e6

export interface FaceJunction {
  x: number
  y: number
  a: number
  b: number
  /** Local edge-run scale for sizing kernels / bridge stamps. */
  scale: number
}

interface FaceConnect {
  junctions: FaceJunction[]
}

const cache = new WeakMap<object, FaceConnect>()

function vertKey(x: number, y: number): string {
  return `${Math.round(x * SNAP)}:${Math.round(y * SNAP)}`
}

function edgeKey(ax: number, ay: number, bx: number, by: number): string {
  const a = vertKey(ax, ay)
  const b = vertKey(bx, by)
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function ringPts(ring: number[]): Pt[] {
  const pts: Pt[] = []
  for (let i = 0; i + 1 < ring.length; i += 2) pts.push({ x: ring[i]!, y: ring[i + 1]! })
  return pts
}

function pointInRing(ring: number[], x: number, y: number): boolean {
  let inside = false
  const n = ring.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i * 2]!
    const yi = ring[i * 2 + 1]!
    const xj = ring[j * 2]!
    const yj = ring[j * 2 + 1]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function pointInFace(face: Face, x: number, y: number): boolean {
  const outer = face.rings[0]
  if (!outer || !pointInRing(outer, x, y)) return false
  for (let i = 1; i < face.rings.length; i++) {
    const hole = face.rings[i]
    if (hole && pointInRing(hole, x, y)) return false
  }
  return true
}

/** Edge adjacency + vertex-only junctions for an arrangement (cached per arrangement object). */
export function faceConnect(arr: Arrangement): FaceConnect {
  const hit = cache.get(arr)
  if (hit) return hit

  const edgeAdj = new Map<number, Set<number>>()
  const edgeOwner = new Map<string, number>()
  const vertFaces = new Map<string, Map<number, Pt>>()

  const link = (a: number, b: number) => {
    if (a === b) return
    let sa = edgeAdj.get(a)
    if (!sa) edgeAdj.set(a, (sa = new Set()))
    let sb = edgeAdj.get(b)
    if (!sb) edgeAdj.set(b, (sb = new Set()))
    sa.add(b)
    sb.add(a)
  }

  for (const face of arr.faces) {
    const ring = face.rings[0]
    if (!ring || ring.length < 6) continue
    const n = ring.length / 2
    for (let i = 0; i < n; i++) {
      const x = ring[i * 2]!
      const y = ring[i * 2 + 1]!
      const vk = vertKey(x, y)
      let at = vertFaces.get(vk)
      if (!at) vertFaces.set(vk, (at = new Map()))
      at.set(face.id, { x, y })
      const j = (i + 1) % n
      const x2 = ring[j * 2]!
      const y2 = ring[j * 2 + 1]!
      const ek = edgeKey(x, y, x2, y2)
      const other = edgeOwner.get(ek)
      if (other === undefined) edgeOwner.set(ek, face.id)
      else link(face.id, other)
    }
  }

  const junctions: FaceJunction[] = []
  const seen = new Set<string>()
  for (const [, at] of vertFaces) {
    if (at.size < 2) continue
    const ids = [...at.keys()]
    const pt = at.values().next().value!
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i]!
        const b = ids[j]!
        if (edgeAdj.get(a)?.has(b)) continue
        const jk = `${a < b ? `${a}:${b}` : `${b}:${a}`}@${vertKey(pt.x, pt.y)}`
        if (seen.has(jk)) continue
        seen.add(jk)
        const fa = arr.faces[a]
        const fb = arr.faces[b]
        const sa = fa ? minCornerRun(ringPts(fa.rings[0] ?? [])) : 1
        const sb = fb ? minCornerRun(ringPts(fb.rings[0] ?? [])) : 1
        junctions.push({
          x: pt.x,
          y: pt.y,
          a,
          b,
          scale: Math.max(1e-3, Math.min(sa, sb)),
        })
      }
    }
  }

  const built = { junctions }
  cache.set(arr, built)
  return built
}

/** Junctions whose both faces are in `ids`. */
export function junctionsInSet(arr: Arrangement, ids: readonly number[]): FaceJunction[] {
  const set = new Set(ids)
  return faceConnect(arr).junctions.filter((j) => set.has(j.a) && set.has(j.b))
}

/** Extra metaball kernels at corner junctions (lattice-style diagonal fuse). */
export function connectivitySources(
  arr: Arrangement,
  ids: readonly number[],
  color: number,
  connectivity: Doc['connectivity'],
): MetaballSource[] {
  if (connectivity === 'edge') return []
  const bridge = connectivity === 'corner-bridge'
  const out: MetaballSource[] = []
  for (const j of junctionsInSet(arr, ids)) {
    const r = bridge
      ? Math.max(0.75, Math.sqrt(j.scale) * 1.25)
      : Math.max(0.5, Math.sqrt(j.scale) * 0.85)
    out.push({ x: j.x, y: j.y, v: color, r })
  }
  return out
}

interface FieldGrid {
  field: Float32Array
  fw: number
  fh: number
  step: number
}

function stampSquare(grid: FieldGrid, cx: number, cy: number, half: number): void {
  const { field, fw, fh, step } = grid
  const x0 = Math.max(0, Math.floor((cx - half) / step))
  const y0 = Math.max(0, Math.floor((cy - half) / step))
  const x1 = Math.min(fw - 1, Math.ceil((cx + half) / step))
  const y1 = Math.min(fh - 1, Math.ceil((cy + half) / step))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) * step
      const py = (y + 0.5) * step
      if (Math.abs(px - cx) <= half && Math.abs(py - cy) <= half) field[y * fw + x] = 1
    }
  }
}

function stampFace(face: Face, grid: FieldGrid): void {
  const { field, fw, fh, step } = grid
  const [minX, minY, maxX, maxY] = face.bbox
  const x0 = Math.max(0, Math.floor(minX / step))
  const y0 = Math.max(0, Math.floor(minY / step))
  const x1 = Math.min(fw - 1, Math.ceil(maxX / step))
  const y1 = Math.min(fh - 1, Math.ceil(maxY / step))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) * step
      const py = (y + 0.5) * step
      if (pointInFace(face, px, py)) field[y * fw + x] = 1
    }
  }
}

/** Drop near-collinear vertices so marching-squares stairs don't read as cell warps. */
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

function pitchOfFaces(arr: Arrangement, ids: readonly number[]): number {
  const runs: number[] = []
  for (const id of ids) {
    const ring = arr.faces[id]?.rings[0]
    if (!ring || ring.length < 6) continue
    const pts = ringPts(ring)
    const run = minCornerRun(pts)
    if (run > 1e-6) runs.push(run)
  }
  if (runs.length === 0) return 1
  runs.sort((a, b) => a - b)
  return runs[Math.floor(runs.length / 2)]!
}

function exactFilletedMerge(
  arr: Arrangement,
  ids: readonly number[],
  fillet: { convex: number; concave: number },
  chamfer: boolean,
): string {
  const list = [...ids]
  if (fillet.convex <= 0 && fillet.concave <= 0) return arr.merge(list)
  const pitch = pitchOfFaces(arr, list)
  let d = ''
  for (const loop of arr.mergeLoops(list)) {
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

/**
 * Corner / corner-bridge silhouette. Edge-only painted clusters use exact `mergeLoops` (keeps rhomb
 * faces geometric). Vertex-touching joins rasterize at a fine step, simplify stairs, then fillet.
 */
export function connectedOutlinePath(
  doc: Doc,
  arr: Arrangement,
  ids: readonly number[],
  boardSize: number,
  fillet: { convex: number; concave: number },
): string {
  if (ids.length === 0) return ''
  const chamfer = doc.style.cornerStyle === 'chamfer'
  const junctions = junctionsInSet(arr, ids)
  // No vertex-only joins among the paint → exact edge union (Via corner must not warp rhombi)
  if (junctions.length === 0) return exactFilletedMerge(arr, ids, fillet, chamfer)

  // Fine field so non-rect faces keep their edges; coarse 240-step was faceting every cell
  const step = Math.max(boardSize / 480, 0.2)
  const fw = Math.ceil(boardSize / step) + 2
  const fh = fw
  const grid: FieldGrid = { field: new Float32Array(fw * fh), fw, fh, step }
  for (const id of ids) {
    const face = arr.faces[id]
    if (face) stampFace(face, grid)
  }
  const bridge = doc.connectivity === 'corner-bridge'
  for (const j of junctions) {
    // corner: thin pinch through the shared vertex; bridge: concave-radius web (lattice parity)
    const half = bridge
      ? Math.max(step * 2, Math.max(0.15, fillet.concave) * j.scale * 0.5)
      : Math.max(step * 0.9, j.scale * 0.04)
    stampSquare(grid, j.x, j.y, half)
  }
  const raw = marchingSquares(grid.field, fw, fh, 0.49)
  const pitch = pitchOfFaces(arr, ids)
  let d = ''
  for (const loop of raw) {
    if (loop.length < 3) continue
    const pts = simplifyNearCollinear(
      loop.map((p) => ({ x: (p.x + 0.5) * step, y: (p.y + 0.5) * step })),
      0.02,
    )
    if (pts.length < 3) continue
    d += emitFilletPath([pts], fillet.convex * pitch, fillet.concave * pitch, chamfer, {
      capArcRadius: true,
    })
  }
  return d
}
