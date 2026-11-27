import type { ReactElement } from 'react'

import { DEFAULT_TRACK_PATTERN } from '../../engine/modular/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Slider } from '../../shared/ui/index.tsx'

/** Labeled field row shared with the project dialog canvas setup. */
function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={className ?? 'block'}>
      <span className="text-muted mb-1 block text-xs max-lg:text-sm">{label}</span>
      {children}
    </label>
  )
}

export const DEFAULT_MODULAR_DIALOG = {
  slotCols: 8,
  slotRows: 8,
  wide: DEFAULT_TRACK_PATTERN.wide,
  gutter: DEFAULT_TRACK_PATTERN.gutter,
  syncAxes: true,
  cornerRadius: 0.35,
  inset: 0.08,
}

/** Modular track/module fields for create/edit project dialog. */
export function ModularSetupFields({
  slotCols,
  slotRows,
  wide,
  gutter,
  syncAxes,
  cornerRadius,
  inset,
  onSlotCols,
  onSlotRows,
  onWide,
  onGutter,
  onSyncAxes,
  onCornerRadius,
  onInset,
}: {
  slotCols: number
  slotRows: number
  wide: string
  gutter: string
  syncAxes: boolean
  cornerRadius: number
  inset: number
  onSlotCols: (v: number) => void
  onSlotRows: (v: number) => void
  onWide: (v: string) => void
  onGutter: (v: string) => void
  onSyncAxes: (v: boolean) => void
  onCornerRadius: (v: number) => void
  onInset: (v: number) => void
}): ReactElement {
  const { t } = useI18n()
  const fieldClass =
    'w-full rounded-md border border-line bg-chip px-2 py-1.5 text-xs text-body outline-none focus:border-accent-line max-lg:min-h-11 max-lg:px-3 max-lg:text-base'
  return (
    <>
      <div className="flex items-end gap-2">
        <Field className="min-w-0 flex-1" label={t('modular.slotCols')}>
          <input
            type="number"
            min={1}
            max={512}
            value={slotCols}
            onChange={(e) =>
              onSlotCols(Math.max(1, Math.min(512, Math.round(Number(e.target.value) || 1))))
            }
            className={fieldClass}
          />
        </Field>
        <span className="text-muted pb-1.5 text-xs">×</span>
        <Field className="min-w-0 flex-1" label={t('modular.slotRows')}>
          <input
            type="number"
            min={1}
            max={512}
            value={slotRows}
            onChange={(e) =>
              onSlotRows(Math.max(1, Math.min(512, Math.round(Number(e.target.value) || 1))))
            }
            className={fieldClass}
          />
        </Field>
      </div>
      <Field label={t('modular.wide')}>
        <input
          type="text"
          value={wide}
          onChange={(e) => onWide(e.target.value)}
          className={fieldClass}
          title={t('modular.dsl.desc')}
        />
      </Field>
      <Field label={t('modular.gutter')}>
        <input
          type="text"
          value={gutter}
          onChange={(e) => onGutter(e.target.value)}
          className={fieldClass}
          title={t('modular.dsl.desc')}
        />
      </Field>
      <label className="text-body flex cursor-pointer items-center gap-2 text-xs max-lg:min-h-11 max-lg:text-sm">
        <input
          type="checkbox"
          checked={syncAxes}
          onChange={(e) => onSyncAxes(e.target.checked)}
          className="accent-indigo-500"
        />
        <span className="pt-0.5">{t('modular.syncAxes')}</span>
      </label>
      <Slider
        label={t('modular.cornerRadius')}
        value={cornerRadius}
        min={0}
        max={1}
        step={0.01}
        display={(v) => `${Math.round(v * 100)}%`}
        onChange={onCornerRadius}
      />
      <Slider
        label={t('modular.inset')}
        value={inset}
        min={0}
        max={0.4}
        step={0.01}
        display={(v) => `${Math.round(v * 100)}%`}
        onChange={onInset}
      />
    </>
  )
}
