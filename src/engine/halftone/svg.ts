/**
 * Serialize a HalftoneScene to an SVG document. One compound path per (kind, color) with nonzero
 * fill so overlapping circles union visually instead of XOR.
 */

import { circleFleck } from '../texture/core.ts'
import type { HalftonePrimitive, HalftoneScene } from './scene.ts'

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0'
  const r = Math.round(n * 1000) / 1000
  return Number.isInteger(r) ? String(r) : String(r)
}

function polyD(points: readonly [number, number][]): string {
  if (points.length < 2) return ''
  const finite = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (finite.length < 2) return ''
  let d = `M${fmt(finite[0]![0])} ${fmt(finite[0]![1])}`
  for (let i = 1; i < finite.length; i++) {
    d += `L${fmt(finite[i]![0])} ${fmt(finite[i]![1])}`
  }
  return `${d}Z`
}

function primitiveD(p: HalftonePrimitive): string {
  if (p.kind === 'circle') return circleFleck(p.x, p.y, p.r)
  return polyD(p.points)
}

interface Bucket {
  color: string
  d: string
}

/**
 * Build an SVG string. Groups are optional wrappers for multi-ink plates (same colour still
 * merges).
 */
export function sceneToSvg(scene: HalftoneScene, groupByColor = false): string {
  const buckets = new Map<string, Bucket>()
  for (const p of scene.primitives) {
    const key = `${p.kind}:${p.color}`
    const prev = buckets.get(key)
    const piece = primitiveD(p)
    if (!piece) continue
    if (prev) prev.d += piece
    else buckets.set(key, { color: p.color, d: piece })
  }

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(scene.width)} ${fmt(scene.height)}" width="${fmt(scene.width)}" height="${fmt(scene.height)}">`,
  )
  if (scene.background) {
    parts.push(`<rect width="100%" height="100%" fill="${scene.background}"/>`)
  }
  if (groupByColor) {
    const byColor = new Map<string, Bucket[]>()
    for (const b of buckets.values()) {
      const list = byColor.get(b.color) ?? []
      list.push(b)
      byColor.set(b.color, list)
    }
    for (const [color, list] of byColor) {
      parts.push(`<g fill="${color}" fill-rule="nonzero">`)
      for (const b of list) parts.push(`<path d="${b.d}"/>`)
      parts.push('</g>')
    }
  } else {
    for (const b of buckets.values()) {
      parts.push(`<path d="${b.d}" fill="${b.color}" fill-rule="nonzero"/>`)
    }
  }
  parts.push('</svg>')
  return parts.join('')
}
