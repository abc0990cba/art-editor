/**
 * Built-in halftone presets (effect-only snapshots — never overwrite canvas size on apply). `demo`
 * picks which public art thumbnail is shown in the gallery.
 */

import type { HalftoneParams } from './params.ts'
import { PRESETS_CLASSIC } from './presets-classic.ts'
import { PRESETS_LIGHT } from './presets-light.ts'
import { PRESETS_SPECIAL } from './presets-special.ts'

export type HalftoneDemoId = 'portrait' | 'skull'

export interface HalftonePreset {
  id: string
  /** Which bundled demo art renders the gallery thumb. */
  demo: HalftoneDemoId
  params: Partial<HalftoneParams>
}

export const HALFTONE_DEMO_URLS: Record<HalftoneDemoId, string> = {
  portrait: '/halftone-demos/portrait.jpg',
  skull: '/halftone-demos/skull.jpg',
}

/** Effect knobs only — canvas size / sampleResolution stay with the open project. */
export const HALFTONE_PRESETS: HalftonePreset[] = [
  ...PRESETS_CLASSIC,
  ...PRESETS_SPECIAL,
  ...PRESETS_LIGHT,
]
