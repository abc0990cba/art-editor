import type { SlotBox } from './slots.ts'
import type { ModularModuleStyle, Track } from './tracks.ts'

const fmt = (v: number) => String(Math.round(v * 1000) / 1000)

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2))
  if (rr <= 0) {
    return `M${fmt(x)} ${fmt(y)}L${fmt(x + w)} ${fmt(y)}L${fmt(x + w)} ${fmt(y + h)}L${fmt(x)} ${fmt(y + h)}Z`
  }
  return [
    `M${fmt(x + rr)} ${fmt(y)}`,
    `L${fmt(x + w - rr)} ${fmt(y)}`,
    `A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x + w)} ${fmt(y + rr)}`,
    `L${fmt(x + w)} ${fmt(y + h - rr)}`,
    `A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x + w - rr)} ${fmt(y + h)}`,
    `L${fmt(x + rr)} ${fmt(y + h)}`,
    `A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x)} ${fmt(y + h - rr)}`,
    `L${fmt(x)} ${fmt(y + rr)}`,
    `A${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(x + rr)} ${fmt(y)}`,
    'Z',
  ].join('')
}

export interface ModulePlacement {
  x: number
  y: number
  w: number
  h: number
  r: number
}

/** Absolute inset from a fraction of the grid's shared reference (min track size). */
export function moduleInsetPx(style: ModularModuleStyle, insetRef: number): number {
  return Math.max(0, insetRef) * Math.min(0.4, Math.max(0, style.inset))
}

/** Full track face rectangle (outer boundary of the frame region). */
export function facePath(slot: SlotBox): string {
  return roundedRectPath(slot.x, slot.y, slot.w, slot.h, 0)
}

/** Inset box + corner radius for the inner module. */
export function modulePlacement(
  slot: SlotBox,
  style: ModularModuleStyle,
  insetRef = Math.min(slot.w, slot.h),
): ModulePlacement {
  const insetPx = moduleInsetPx(style, insetRef)
  const x = slot.x + insetPx
  const y = slot.y + insetPx
  const w = Math.max(0.01, slot.w - insetPx * 2)
  const h = Math.max(0.01, slot.h - insetPx * 2)
  const t = Math.min(1, Math.max(0, style.cornerRadius))
  const r = t * (Math.min(w, h) / 2)
  return { x, y, w, h, r }
}

/** Inner module path (rounded+inset). */
export function modulePath(
  slot: SlotBox,
  style: ModularModuleStyle,
  insetRef = Math.min(slot.w, slot.h),
): string {
  const p = modulePlacement(slot, style, insetRef)
  return roundedRectPath(p.x, p.y, p.w, p.h, p.r)
}

/**
 * Outer frame = face rectangle minus inner module (evenodd). The gap defined by inset/rounding — a
 * square-with-hole when the module sits inside the track box.
 */
export function framePath(
  slot: SlotBox,
  style: ModularModuleStyle,
  insetRef = Math.min(slot.w, slot.h),
): string {
  return facePath(slot) + modulePath(slot, style, insetRef)
}

/** True when inset/radius leave a non-empty frame around the module. */
export function frameHasArea(
  slot: SlotBox,
  style: ModularModuleStyle,
  insetRef = Math.min(slot.w, slot.h),
): boolean {
  const p = modulePlacement(slot, style, insetRef)
  if (p.r > 0) return true
  return p.x > slot.x || p.y > slot.y || p.x + p.w < slot.x + slot.w || p.y + p.h < slot.y + slot.h
}

/** Point-in-rounded-rect for inner-module hit-testing. */
export function pointInModule(p: ModulePlacement, x: number, y: number): boolean {
  const { x: rx, y: ry, w, h, r } = p
  if (x < rx || y < ry || x >= rx + w || y >= ry + h) return false
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2))
  if (rr <= 0) return true
  const inXBand = x >= rx + rr && x <= rx + w - rr
  const inYBand = y >= ry + rr && y <= ry + h - rr
  if (inXBand || inYBand) return true
  const cx = x < rx + rr ? rx + rr : rx + w - rr
  const cy = y < ry + rr ? ry + rr : ry + h - rr
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= rr * rr
}

/** Empty-slot module chrome outlines. */
export function moduleGuidePath(
  slots: readonly SlotBox[],
  style: ModularModuleStyle,
  insetRef?: number,
): string {
  return slots.map((s) => modulePath(s, style, insetRef ?? Math.min(s.w, s.h))).join('')
}

/** Track skeleton lines. */
export function trackGuidePath(
  w: number,
  h: number,
  colTracks: readonly Track[],
  rowTracks: readonly Track[],
): string {
  const parts: string[] = []
  for (const t of colTracks) {
    parts.push(`M${fmt(t.start)} 0L${fmt(t.start)} ${fmt(h)}`)
  }
  parts.push(`M${fmt(w)} 0L${fmt(w)} ${fmt(h)}`)
  for (const t of rowTracks) {
    parts.push(`M0 ${fmt(t.start)}L${fmt(w)} ${fmt(t.start)}`)
  }
  parts.push(`M0 ${fmt(h)}L${fmt(w)} ${fmt(h)}`)
  return parts.join('')
}
