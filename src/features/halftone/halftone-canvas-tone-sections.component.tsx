import type { ReactElement } from 'react'

import {
  deriveHalftoneBounds,
  type HalftoneGrid,
  type HalftoneParams,
  type HalftonePlacement,
} from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CheckRow, Chip, Section, Slider } from '../../shared/ui/index.tsx'

const GRIDS: HalftoneGrid[] = ['square', 'hex', 'triangle', 'radial', 'line', 'column']
const PLACES: HalftonePlacement[] = ['lattice', 'stipple', 'quadtree']

export function HalftoneCanvasToneSections({
  params,
  patch,
}: {
  params: HalftoneParams
  patch: (p: Partial<HalftoneParams>) => void
}): ReactElement {
  const { t } = useI18n()
  const b = deriveHalftoneBounds({
    outputWidth: params.outputWidth,
    outputHeight: params.outputHeight,
    sampleResolution: params.sampleResolution,
    cellSize: params.cellSize,
    grid: params.grid,
    placement: params.placement,
  })
  return (
    <>
      <Section title={t('halftone.section.canvas')}>
        <Slider
          label={t('halftone.outputWidth')}
          value={params.outputWidth}
          min={b.canvas.w.min}
          max={b.canvas.w.max}
          step={b.canvas.w.step}
          onChange={(v) => patch({ outputWidth: v })}
        />
        <Slider
          label={t('halftone.outputHeight')}
          value={params.outputHeight}
          min={b.canvas.h.min}
          max={b.canvas.h.max}
          step={b.canvas.h.step}
          onChange={(v) => patch({ outputHeight: v })}
        />
        <Slider
          label={t('halftone.sampleResolution')}
          value={params.sampleResolution}
          min={b.sampleResolution.min}
          max={b.sampleResolution.max}
          step={b.sampleResolution.step}
          onChange={(v) => patch({ sampleResolution: v })}
        />
      </Section>

      <Section title={t('halftone.section.tone')}>
        <Slider
          label={t('halftone.blur')}
          value={params.blur}
          min={b.blur.min}
          max={b.blur.max}
          step={b.blur.step}
          onChange={(v) => patch({ blur: v })}
        />
        <Slider
          label={t('halftone.gamma')}
          value={params.gamma}
          min={b.gamma.min}
          max={b.gamma.max}
          step={b.gamma.step}
          onChange={(v) => patch({ gamma: v })}
        />
        <Slider
          label={t('halftone.contrast')}
          value={params.contrast}
          min={b.contrast.min}
          max={b.contrast.max}
          step={b.contrast.step}
          onChange={(v) => patch({ contrast: v })}
        />
        <Slider
          label={t('halftone.black')}
          value={params.black}
          min={b.black.min}
          max={b.black.max}
          step={b.black.step}
          onChange={(v) => patch({ black: v })}
        />
        <Slider
          label={t('halftone.white')}
          value={params.white}
          min={b.white.min}
          max={b.white.max}
          step={b.white.step}
          onChange={(v) => patch({ white: v })}
        />
        <CheckRow
          label={t('halftone.autoTone')}
          checked={params.autoTone}
          onChange={(v) => patch({ autoTone: v })}
        />
        <CheckRow
          label={t('halftone.normalize')}
          checked={params.normalize}
          onChange={(v) => patch({ normalize: v })}
        />
        <CheckRow
          label={t('halftone.invert')}
          checked={params.invert}
          onChange={(v) => patch({ invert: v })}
        />
      </Section>

      <GridSection params={params} patch={patch} />
    </>
  )
}

function GridSection({
  params,
  patch,
}: {
  params: HalftoneParams
  patch: (p: Partial<HalftoneParams>) => void
}): ReactElement {
  const { t } = useI18n()
  const b = deriveHalftoneBounds({
    outputWidth: params.outputWidth,
    outputHeight: params.outputHeight,
    sampleResolution: params.sampleResolution,
    cellSize: params.cellSize,
    grid: params.grid,
    placement: params.placement,
  })
  return (
    <Section title={t('halftone.section.grid')}>
      <div className="flex flex-wrap gap-1">
        {PLACES.map((p) => (
          <Chip key={p} active={params.placement === p} onClick={() => patch({ placement: p })}>
            {t(`halftone.placement.${p}`)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {GRIDS.map((g) => (
          <Chip key={g} active={params.grid === g} onClick={() => patch({ grid: g })}>
            {t(`halftone.grid.${g}`)}
          </Chip>
        ))}
      </div>
      <Slider
        label={t('halftone.cellSize')}
        value={params.grid === 'line' ? params.lineSpacing : params.cellSize}
        min={params.grid === 'line' ? b.lineSpacing.min : b.cellSize.min}
        max={params.grid === 'line' ? b.lineSpacing.max : b.cellSize.max}
        step={0.5}
        onChange={(v) =>
          patch(params.grid === 'line' ? { lineSpacing: v, cellSize: v } : { cellSize: v })
        }
      />
      <Slider
        label={t('halftone.angle')}
        value={params.angle}
        min={b.angle.min}
        max={b.angle.max}
        step={b.angle.step}
        onChange={(v) => patch({ angle: v })}
      />
      <Slider
        label={t('halftone.jitter')}
        value={params.jitter}
        min={b.jitter.min}
        max={b.jitter.max}
        step={b.jitter.step}
        onChange={(v) => patch({ jitter: v })}
      />
    </Section>
  )
}
