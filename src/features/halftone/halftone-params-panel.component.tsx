import type { ReactElement } from 'react'

import {
  canvasSizeFromBitmap,
  defaultCellSize,
  deriveHalftoneBounds,
  resetHalftoneParams,
} from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CheckRow, Chip, Section, Slider, TextField } from '../../shared/ui/index.tsx'
import { useStore } from '../../state/editor.store.ts'
import { HalftoneCanvasToneSections } from './halftone-canvas-tone-sections.component.tsx'
import { HalftoneLayersPanel } from './halftone-layers-panel.component.tsx'
import {
  HalftoneLineSection,
  HalftoneMarkSection,
} from './halftone-mark-line-sections.component.tsx'

/** Right-column parameter panel; slider ranges come from adaptive bounds. */
export function HalftoneParamsPanel(): ReactElement {
  const { t } = useI18n()
  const params = useStore((s) => s.halftoneParams)
  const source = useStore((s) => s.halftoneSource)
  const patch = useStore((s) => s.patchHalftoneParams)
  const apply = useStore((s) => s.applyHalftoneParams)
  const b = deriveHalftoneBounds({
    outputWidth: params.outputWidth,
    outputHeight: params.outputHeight,
    sampleResolution: params.sampleResolution,
    cellSize: params.cellSize,
    grid: params.grid,
    placement: params.placement,
  })
  const ribbonGrid = params.grid === 'line' || params.grid === 'ring'

  const onReset = (): void => {
    if (!source) {
      apply(resetHalftoneParams({ fit: params.fit }))
      return
    }
    const size = canvasSizeFromBitmap(source.width, source.height, params.sampleResolution)
    const cell = defaultCellSize(size.outputWidth, size.outputHeight)
    apply(
      resetHalftoneParams({
        ...size,
        cellSize: cell,
        lineSpacing: cell,
        sampleResolution: params.sampleResolution,
        fit: params.fit,
      }),
    )
  }

  return (
    <div className="flex flex-col gap-1 p-1">
      <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1">
        <span className="text-muted text-label font-semibold tracking-widest uppercase">
          {t('halftone.params')}
        </span>
        <Chip onClick={onReset} title={t('halftone.resetParams.desc')}>
          {t('halftone.resetParams')}
        </Chip>
      </div>

      <HalftoneLayersPanel />
      <HalftoneCanvasToneSections params={params} patch={patch} />
      {ribbonGrid ? (
        <HalftoneLineSection params={params} patch={patch} />
      ) : (
        <HalftoneMarkSection params={params} patch={patch} />
      )}

      <Section title={t('halftone.section.merge')} icon="texture" defaultOpen>
        <Slider
          label={t('halftone.merge')}
          title={t('halftone.merge.desc')}
          value={params.merge}
          min={b.merge.min}
          max={b.merge.max}
          step={b.merge.step}
          onChange={(v) => patch({ merge: v })}
        />
        <Slider
          label={t('halftone.iso')}
          title={t('halftone.iso.desc')}
          value={params.iso}
          min={b.iso.min}
          max={b.iso.max}
          step={b.iso.step}
          onChange={(v) => patch({ iso: v })}
        />
        <div className="flex flex-wrap gap-1">
          {(['tight', 'smooth', 'gooey'] as const).map((f) => (
            <Chip
              key={f}
              active={params.falloff === f}
              onClick={() => patch({ falloff: f })}
              title={t(`halftone.falloff.${f}.desc`)}
            >
              {t(`halftone.falloff.${f}`)}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title={t('halftone.section.color')} icon="color">
        <div className="flex flex-wrap gap-1">
          {(['mono', 'duotone', 'cmyk'] as const).map((m) => (
            <Chip key={m} active={params.colorMode === m} onClick={() => patch({ colorMode: m })}>
              {t(`halftone.colorMode.${m}`)}
            </Chip>
          ))}
        </div>
        <ColorField
          label={t('halftone.ink')}
          value={params.ink}
          onChange={(v) => patch({ ink: v })}
        />
        {params.colorMode === 'duotone' && (
          <ColorField
            label={t('halftone.secondInk')}
            value={params.secondInk}
            onChange={(v) => patch({ secondInk: v })}
          />
        )}
        <ColorField
          label={t('halftone.background')}
          value={params.background}
          onChange={(v) => patch({ background: v })}
        />
        <CheckRow
          label={t('halftone.includeBackground')}
          checked={params.includeBackground}
          onChange={(v) => patch({ includeBackground: v })}
        />
        <div className="flex flex-col gap-1">
          <span className="text-muted text-xs" title={t('halftone.seed.desc')}>
            {t('halftone.seed')}
          </span>
          <TextField
            value={String(params.seed)}
            onChange={(v) => {
              const n = Number(v)
              if (Number.isFinite(n)) patch({ seed: n })
            }}
          />
        </div>
      </Section>
    </div>
  )
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}): ReactElement {
  return (
    <label className="text-muted flex items-center gap-2 text-xs">
      {label}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
      />
    </label>
  )
}
