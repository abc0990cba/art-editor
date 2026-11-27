import { clampModularSpec, defaultModularSquareSpec, type ModularSquareSpec } from './tracks.ts'

/** Deserialize a modular square spec from project JSON (tolerant). */
export function parseModularSpec(raw: unknown, cols: number, rows: number): ModularSquareSpec {
  const fallback = defaultModularSquareSpec(cols, rows)
  if (typeof raw !== 'object' || raw === null) return fallback
  const m = raw as Record<string, unknown>
  const col = (m['colPattern'] ?? {}) as Record<string, unknown>
  const row = (m['rowPattern'] ?? {}) as Record<string, unknown>
  const mod = (m['module'] ?? {}) as Record<string, unknown>
  return clampModularSpec({
    family: 'modularSquare',
    slotCols: Number(m['slotCols']) || cols,
    slotRows: Number(m['slotRows']) || rows,
    colPattern: {
      wide: typeof col['wide'] === 'string' ? col['wide'] : fallback.colPattern.wide,
      gutter: typeof col['gutter'] === 'string' ? col['gutter'] : fallback.colPattern.gutter,
    },
    rowPattern: {
      wide: typeof row['wide'] === 'string' ? row['wide'] : fallback.rowPattern.wide,
      gutter: typeof row['gutter'] === 'string' ? row['gutter'] : fallback.rowPattern.gutter,
    },
    syncAxes: m['syncAxes'] !== false,
    module: {
      cornerRadius: Number(mod['cornerRadius'] ?? fallback.module.cornerRadius),
      inset: Number(mod['inset'] ?? fallback.module.inset),
    },
  })
}
