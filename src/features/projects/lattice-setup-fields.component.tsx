import { type ReactElement } from 'react'

import { MAX_SIZE } from '../../engine/core/doc.ts'
import { SIZE_GROUPS } from '../../engine/core/sizes.ts'
import { GRID_TYPES, type GridType } from '../../engine/grids/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip, Slider } from '../../shared/ui/index.tsx'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../shared/ui/shadcn/select.tsx'

const sizeKey = (cols: number, rows: number) => `${cols}×${rows}`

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

const TRIGGER_CLS =
  'border-line bg-chip text-body dark:border-line dark:bg-chip h-auto w-full rounded-md px-2 py-1.5 text-xs max-lg:min-h-11 max-lg:px-3 max-lg:py-2.5 max-lg:text-sm'

/**
 * Canvas setup half of the dialog: size inputs, preset picker, grid type + rotation (pixel projects
 * only).
 */
export function LatticeSetupFields({
  cols,
  rows,
  gridType,
  even,
  rotation,
  onCols,
  onRows,
  onGridType,
  onEven,
  onRotation,
}: {
  cols: number
  rows: number
  gridType: GridType
  even: boolean
  rotation: number
  onCols: (v: number) => void
  onRows: (v: number) => void
  onGridType: (v: GridType) => void
  onEven: (v: boolean) => void
  onRotation: (v: number) => void
}): ReactElement {
  const { t } = useI18n()
  const currentKey = sizeKey(cols, rows)
  const isPreset = SIZE_GROUPS.some((g) =>
    g.sizes.some((size) => sizeKey(size.cols, size.rows) === currentKey),
  )
  const fieldClass =
    'w-full rounded-md border border-line bg-chip px-2 py-1.5 text-xs text-body outline-none focus:border-accent-line max-lg:min-h-11 max-lg:px-3 max-lg:text-base'

  return (
    <>
      <div className="flex items-end gap-2">
        <Field className="min-w-0 flex-1" label={t('top.width')}>
          <input
            type="number"
            min={1}
            max={MAX_SIZE}
            value={cols}
            onChange={(e) =>
              onCols(Math.max(1, Math.min(MAX_SIZE, Math.round(Number(e.target.value) || 1))))
            }
            className={fieldClass}
          />
        </Field>
        <span className="text-muted pb-1.5 text-xs">×</span>
        <Field className="min-w-0 flex-1" label={t('top.height')}>
          <input
            type="number"
            min={1}
            max={MAX_SIZE}
            value={rows}
            onChange={(e) =>
              onRows(Math.max(1, Math.min(MAX_SIZE, Math.round(Number(e.target.value) || 1))))
            }
            className={fieldClass}
          />
        </Field>
      </div>

      <Field label={t('top.sizePreset')}>
        <Select
          value={isPreset ? currentKey : ''}
          onValueChange={(v) => {
            const [c, r] = v.split('×').map(Number)
            if (c && r) {
              onCols(c)
              onRows(r)
            }
          }}
        >
          <SelectTrigger className={TRIGGER_CLS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {!isPreset && <SelectItem value={currentKey}>{currentKey}</SelectItem>}
            {SIZE_GROUPS.map((g) => (
              <SelectGroup key={g.ratio}>
                <SelectLabel className="text-overline text-muted">
                  {g.name ? `${g.ratio} · ${g.name}` : g.ratio}
                </SelectLabel>
                {g.sizes.map((s) => {
                  const key = sizeKey(s.cols, s.rows)
                  return (
                    <SelectItem key={key} value={key}>
                      {key}
                      {s.odd ? ` (${t('top.odd')})` : ''}
                    </SelectItem>
                  )
                })}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label={t('project.grid')}>
        <Select value={gridType} onValueChange={(v) => onGridType(v as GridType)}>
          <SelectTrigger className={TRIGGER_CLS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GRID_TYPES.map((gt) => (
              <SelectItem key={gt} value={gt}>
                {t(`grid.${gt}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="flex gap-1">
          {[0, 15, 30, 45, 60].map((a) => (
            <Chip
              key={a}
              active={rotation === a}
              title={t('grid.rotation.desc')}
              onClick={() => onRotation(a)}
            >
              {a}°
            </Chip>
          ))}
        </div>
        <Slider
          label={t('grid.rotation')}
          value={rotation}
          min={0}
          max={355}
          step={5}
          display={(v) => `${Math.round(v)}°`}
          title={t('grid.rotation.desc')}
          onChange={onRotation}
        />
      </div>

      {gridType === 'radial' && (
        <label className="text-body flex cursor-pointer items-center gap-2 text-xs max-lg:min-h-11 max-lg:text-sm">
          <input
            type="checkbox"
            checked={even}
            onChange={(e) => onEven(e.target.checked)}
            className="accent-indigo-500"
          />
          <span className="pt-0.5">{t('grid.evenCells')}</span>
        </label>
      )}
    </>
  )
}
