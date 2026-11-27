import { isModularDoc } from '../../engine/core/doc.ts'
import type { ModularSquareSpec } from '../../engine/modular/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CheckRow, Section, Slider, TextField } from '../../shared/ui/index.tsx'
import { useStore } from '../../state/editor.store.ts'

/** Live modular track / module controls (hidden for lattice documents). */
export function ModularSection() {
  const { t } = useI18n()
  const doc = useStore((s) => s.doc)
  const setModularSpec = useStore((s) => s.setModularSpec)
  if (!isModularDoc(doc) || !doc.modular) return null

  const spec = doc.modular
  const commit = (next: ModularSquareSpec) => setModularSpec(next)

  return (
    <Section title={t('modular.section')} icon="canvas">
      <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span>{t('modular.slotCols')}</span>
        <TextField
          value={String(spec.slotCols)}
          onChange={(v) =>
            commit({
              ...spec,
              slotCols: Math.max(1, Math.min(512, Math.round(Number(v) || 1))),
            })
          }
        />
      </div>
      <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span>{t('modular.slotRows')}</span>
        <TextField
          value={String(spec.slotRows)}
          onChange={(v) =>
            commit({
              ...spec,
              slotRows: Math.max(1, Math.min(512, Math.round(Number(v) || 1))),
            })
          }
        />
      </div>
      <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span title={t('modular.dsl.desc')}>{t('modular.wide')}</span>
        <TextField
          value={spec.colPattern.wide}
          onChange={(v) =>
            commit({
              ...spec,
              colPattern: { ...spec.colPattern, wide: v },
              rowPattern: spec.syncAxes ? { ...spec.colPattern, wide: v } : spec.rowPattern,
            })
          }
        />
      </div>
      <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span title={t('modular.dsl.desc')}>{t('modular.gutter')}</span>
        <TextField
          value={spec.colPattern.gutter}
          onChange={(v) =>
            commit({
              ...spec,
              colPattern: { ...spec.colPattern, gutter: v },
              rowPattern: spec.syncAxes ? { ...spec.colPattern, gutter: v } : spec.rowPattern,
            })
          }
        />
      </div>
      <CheckRow
        label={t('modular.syncAxes')}
        checked={!!spec.syncAxes}
        onChange={(v) =>
          commit({
            ...spec,
            syncAxes: v,
            rowPattern: v ? { ...spec.colPattern } : spec.rowPattern,
          })
        }
      />
      <Slider
        label={t('modular.cornerRadius')}
        value={spec.module.cornerRadius}
        min={0}
        max={1}
        step={0.01}
        display={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => commit({ ...spec, module: { ...spec.module, cornerRadius: v } })}
      />
      <Slider
        label={t('modular.inset')}
        value={spec.module.inset}
        min={0}
        max={0.4}
        step={0.01}
        display={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => commit({ ...spec, module: { ...spec.module, inset: v } })}
      />
    </Section>
  )
}
