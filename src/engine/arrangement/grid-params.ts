/** Parametric knobs for construction grids. */

export type GridParams = Record<string, number>

export interface GridParamDef {
  id: string
  /** I18n key under arrangement.param.* */
  labelKey: string
  min: number
  max: number
  step: number
  default: number
}

/** 0/1 toggles (step 1 on [0, 1]) — rendered as checkboxes, not sliders. */
export function isBinaryParam(d: GridParamDef): boolean {
  return d.min === 0 && d.max === 1 && d.step === 1
}

/** Merge stored overrides onto the grid's declared defaults and clamp. */
export function resolveParams(
  defs: readonly GridParamDef[] | undefined,
  raw: GridParams | undefined,
): GridParams {
  const out: GridParams = {}
  if (!defs) return out
  for (const d of defs) {
    const v = raw?.[d.id]
    const n = typeof v === 'number' && Number.isFinite(v) ? v : d.default
    const stepped = d.step > 0 ? Math.round(n / d.step) * d.step : n
    out[d.id] = Math.min(d.max, Math.max(d.min, stepped))
  }
  return out
}

export function defaultParams(defs: readonly GridParamDef[] | undefined): GridParams {
  return resolveParams(defs, undefined)
}

/** Stable cache key fragment for a resolved param bag. */
export function paramsKey(params: GridParams): string {
  const keys = Object.keys(params).sort()
  if (keys.length === 0) return ''
  return keys.map((k) => `${k}=${params[k]}`).join(',')
}

export function paramsEqual(a: GridParams, b: GridParams): boolean {
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  if (ka.length !== kb.length) return false
  for (const k of ka) {
    if (a[k] !== b[k]) return false
  }
  return true
}
