import {
  arrangementGuidePrimitives,
  arrangementOverlayPath,
  GRIDS,
} from '../../engine/arrangement/index.ts'
import { isArrangementDoc } from '../../engine/core/doc.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Section } from '../../shared/ui/index.tsx'
import { useStore } from '../../state/editor.store.ts'

/** Grid library picker for CreateX-style arrangement documents. */
export function ArrangementSection() {
  const { t } = useI18n()
  const doc = useStore((s) => s.doc)
  const setArrangementGrid = useStore((s) => s.setArrangementGrid)
  if (!isArrangementDoc(doc) || !doc.arrangement) return null

  const current = doc.arrangement.gridId

  return (
    <Section title={t('arrangement.section')} icon="canvas">
      <p className="text-muted text-[10px] leading-snug">{t('arrangement.hint')}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {GRIDS.map((g) => {
          const active = g.id === current
          const d = arrangementOverlayPath(
            arrangementGuidePrimitives({ gridId: g.id, basis: [g.id] }),
          )
          return (
            <button
              key={g.id}
              type="button"
              title={g.hint}
              aria-pressed={active}
              onClick={() => setArrangementGrid(g.id)}
              className={`bg-chip hover:bg-chip/80 flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors ${
                active ? 'border-fg' : 'border-transparent'
              }`}
            >
              <svg viewBox="0 0 240 240" className="text-muted aspect-square w-full" aria-hidden>
                <path d={d} fill="none" stroke="currentColor" strokeWidth={1.25} />
              </svg>
              <span className="text-body truncate text-[9px] leading-tight">{g.name}</span>
            </button>
          )
        })}
      </div>
      <p className="text-body text-[10px]">
        {GRIDS.find((g) => g.id === current)?.name ?? current}
      </p>
    </Section>
  )
}
