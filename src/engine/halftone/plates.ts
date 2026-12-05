/** Multi-ink plate setups: duotone (two angles) and CMYK print angles. */

import type { HalftoneParams } from './params.ts'

export interface InkPlate {
  ink: string
  angle: number
  /** Channel weight for CMYK; 1 for mono/duotone */
  weight: 'full' | 'c' | 'm' | 'y' | 'k'
}

const CMYK_ANGLES = { c: 15, m: 75, y: 0, k: 45 } as const

/** Resolve which ink plates to render for the current colour mode. */
export function resolvePlates(params: HalftoneParams): InkPlate[] {
  if (params.colorMode === 'duotone') {
    return [
      { ink: params.ink, angle: params.angle, weight: 'full' },
      { ink: params.secondInk, angle: (params.angle + 30) % 180, weight: 'full' },
    ]
  }
  if (params.colorMode === 'cmyk') {
    return [
      { ink: '#00aee8', angle: CMYK_ANGLES.c, weight: 'c' },
      { ink: '#e6007e', angle: CMYK_ANGLES.m, weight: 'm' },
      { ink: '#ffed00', angle: CMYK_ANGLES.y, weight: 'y' },
      { ink: '#111111', angle: CMYK_ANGLES.k, weight: 'k' },
    ]
  }
  return [{ ink: params.ink, angle: params.angle, weight: 'full' }]
}

/**
 * Remap a mono ink field sample for a CMYK plate using a cheap RGB→CMY proxy on the average (full =
 * unchanged). For true separations the tone field is still luminance; plate weight just scales
 * coverage so plates do not all print solid black.
 */
export function plateInkScale(weight: InkPlate['weight']): number {
  if (weight === 'full' || weight === 'k') return 1
  if (weight === 'c') return 0.85
  if (weight === 'm') return 0.8
  return 0.7
}
