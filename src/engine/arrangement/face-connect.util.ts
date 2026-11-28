/**
 * Face adjacency for construction grids + outline silhouettes that match pixel-grid steel fillets:
 * exact edge unions, circular bridges spliced into one loop at vertex junctions, then constant-R
 * circular fillets on every outer and inner corner.
 */
import type { Doc } from '../core/doc.ts'
import type { Pt } from '../geometry/marching-squares.ts'
import type { MetaballSource } from '../geometry/metaball-field.ts'
import { emitFilletPath } from '../geometry/outline.ts'
import { minCornerRun } from '../geometry/poly-path.ts'
import type { Arrangement } from './geometry.ts'
import { fuseLoopsAtJunctions, simplifyNearCollinear } from './silhouette-join.util.ts'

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
      ? Math.max(1.2, Math.sqrt(j.scale) * 1.65)
      : Math.max(0.7, Math.sqrt(j.scale) * 1.05)
    out.push({ x: j.x, y: j.y, v: color, r })
  }
  return out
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

function filletedLoops(
  loops: Pt[][],
  fillet: { convex: number; concave: number },
  pitch: number,
  chamfer: boolean,
): string {
  if (fillet.convex <= 0 && fillet.concave <= 0) {
    let d = ''
    for (const loop of loops) {
      if (loop.length < 3) continue
      d += `M${loop.map((p) => `${p.x} ${p.y}`).join('L')}Z`
    }
    return d
  }
  let d = ''
  for (const loop of loops) {
    if (loop.length < 3) continue
    d += emitFilletPath(
      [simplifyNearCollinear(loop)],
      fillet.convex * pitch,
      fillet.concave * pitch,
      chamfer,
      { constantRadius: true },
    )
  }
  return d
}

/**
 * Outline / rounded-pixels silhouette for construction grids.
 *
 * 1. Exact `mergeLoops` (straight / arc guide edges stay geometric)
 * 2. Corner / corner-bridge: empty-wedge diamond pinch/web in the loop (concave neck, not a blob)
 * 3. Constant-radius circular fillets on every outer and inner corner (steel-shape look)
 */
export function connectedOutlinePath(
  doc: Doc,
  arr: Arrangement,
  ids: readonly number[],
  _boardSize: number,
  fillet: { convex: number; concave: number },
): string {
  if (ids.length === 0) return ''
  const chamfer = doc.style.cornerStyle === 'chamfer'
  const pitch = pitchOfFaces(arr, ids)
  let loops = arr.mergeLoops(ids).map((l) => simplifyNearCollinear(l))
  if (doc.connectivity !== 'edge') {
    const junctions = junctionsInSet(arr, ids)
    if (junctions.length > 0) {
      const bridge = doc.connectivity === 'corner-bridge'
      // Via corner: shallow pinch so concaveRadius fillets a concave neck (not a convex blob).
      // Corner+bridge: deeper empty-wedge web; neck corners still fillet concave.
      loops = fuseLoopsAtJunctions(loops, junctions, (j) =>
        bridge
          ? Math.max(pitch * 0.12, Math.max(0.15, fillet.concave) * j.scale * 0.5)
          : Math.max(pitch * 0.012, j.scale * 0.025),
      )
    }
  }
  if (fillet.convex <= 0 && fillet.concave <= 0 && doc.connectivity === 'edge') {
    return arr.merge(ids)
  }
  return filletedLoops(loops, fillet, pitch, chamfer)
}
