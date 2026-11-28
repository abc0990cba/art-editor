/**
 * Face adjacency for construction grids: edge neighbours vs vertex-only (corner) junctions. Outline
 * joins corner-touching faces with exact face unions plus circular junction disks (no face
 * raster).
 */
import type { Doc } from '../core/doc.ts'
import type { Pt } from '../geometry/marching-squares.ts'
import type { MetaballSource } from '../geometry/metaball-field.ts'
import { emitFilletPath } from '../geometry/outline.ts'
import { fmt, minCornerRun } from '../geometry/poly-path.ts'
import type { Arrangement } from './geometry.ts'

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
    // Circular kernels at the shared vertex — sized to span a round neck between face centres
    const r = bridge
      ? Math.max(1.2, Math.sqrt(j.scale) * 1.65)
      : Math.max(0.7, Math.sqrt(j.scale) * 1.05)
    out.push({ x: j.x, y: j.y, v: color, r })
  }
  return out
}

/** True circle subpath (two semicircle arcs) — round junction bridges, never square pads. */
function filledCirclePath(cx: number, cy: number, r: number): string {
  if (!(r > 0)) return ''
  const rr = fmt(r)
  return `M${fmt(cx + r)} ${fmt(cy)}A${rr} ${rr} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}A${rr} ${rr} 0 1 0 ${fmt(cx + r)} ${fmt(cy)}Z`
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
 * Corner / corner-bridge silhouette.
 *
 * Exact `mergeLoops` for painted faces (edges stay geometric). Vertex joins get **true circles** at
 * the shared point — round bridges, not square pads and not a face-melting raster.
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
  // Exact edge unions first — cell faces stay geometric under every connectivity mode
  let d = exactFilletedMerge(arr, ids, fillet, chamfer)
  const junctions = junctionsInSet(arr, ids)
  if (junctions.length === 0) return d

  const bridge = doc.connectivity === 'corner-bridge'
  const pitch = pitchOfFaces(arr, ids)
  for (const j of junctions) {
    // Round disk: corner = thin pinch; bridge = concave-scaled circular neck
    const r = bridge
      ? Math.max(pitch * 0.12, Math.max(0.2, fillet.concave) * j.scale * 0.55)
      : Math.max(pitch * 0.04, j.scale * 0.08)
    d += filledCirclePath(j.x, j.y, r)
  }
  return d
}
