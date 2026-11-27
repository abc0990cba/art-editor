/**
 * Per-pattern guide-brightness channels: which overlay roles a grid exposes and how to label them.
 * Untagged primitives are assigned by kind (seg → track, circle → center) when the pattern declares
 * those roles.
 */
import type { GuideRole, Primitive } from './geometry.ts'

export interface GuideToneChannel {
  role: GuideRole
  /** I18n key under arrangement.guides.* */
  labelKey: string
}

export interface ArrangementGuideTone {
  tracks: number
  corners: number
  centers: number
  /** When false, hide all construction guides for this pattern. Default true. */
  visible: boolean
}

export const DEFAULT_ARRANGEMENT_GUIDE_TONE: ArrangementGuideTone = {
  tracks: 0.85,
  corners: 0.7,
  centers: 0.95,
  visible: true,
}

export const TONE_LINES: readonly GuideToneChannel[] = [
  { role: 'track', labelKey: 'arrangement.guides.lines' },
]

export const TONE_CIRCLES: readonly GuideToneChannel[] = [
  { role: 'center', labelKey: 'arrangement.guides.circles' },
]

export const TONE_LINES_CIRCLES: readonly GuideToneChannel[] = [
  { role: 'track', labelKey: 'arrangement.guides.lines' },
  { role: 'center', labelKey: 'arrangement.guides.circles' },
]

export const TONE_SPOKES_RINGS: readonly GuideToneChannel[] = [
  { role: 'track', labelKey: 'arrangement.guides.spokes' },
  { role: 'center', labelKey: 'arrangement.guides.rings' },
]

export const TONE_LINES_RINGS: readonly GuideToneChannel[] = [
  { role: 'track', labelKey: 'arrangement.guides.lines' },
  { role: 'center', labelKey: 'arrangement.guides.rings' },
]

export const TONE_CIRCLES_IN_SQUARES: readonly GuideToneChannel[] = [
  { role: 'track', labelKey: 'arrangement.guides.tracks' },
  { role: 'corner', labelKey: 'arrangement.guides.corners' },
  { role: 'center', labelKey: 'arrangement.guides.centers' },
]

/** Merge stored overrides onto defaults (missing roles keep the default opacity / visibility). */
export function resolveGuideTone(
  stored: Partial<ArrangementGuideTone> | undefined,
): ArrangementGuideTone {
  return {
    tracks: clamp01(stored?.tracks, DEFAULT_ARRANGEMENT_GUIDE_TONE.tracks),
    corners: clamp01(stored?.corners, DEFAULT_ARRANGEMENT_GUIDE_TONE.corners),
    centers: clamp01(stored?.centers, DEFAULT_ARRANGEMENT_GUIDE_TONE.centers),
    visible: stored?.visible !== false,
  }
}

function clamp01(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback
}

/**
 * If primitives already carry roles (e.g. Circles-in-squares), leave them. Otherwise tag by kind
 * using the pattern's declared channels: segments → track, circles → center (or the sole role).
 */
export function ensureGuideRoles(
  prims: readonly Primitive[],
  channels: readonly GuideToneChannel[],
): Primitive[] {
  if (prims.length === 0) return []
  if (prims.some((p) => p.role)) return [...prims]
  const roles = new Set(channels.map((c) => c.role))
  const lineRole: GuideRole = roles.has('track') ? 'track' : (channels[0]?.role ?? 'track')
  const circleRole: GuideRole = roles.has('center')
    ? 'center'
    : roles.has('corner')
      ? 'corner'
      : lineRole
  return prims.map((p) => ({ ...p, role: p.kind === 'seg' ? lineRole : circleRole }))
}
