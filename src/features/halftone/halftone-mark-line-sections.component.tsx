import type { ReactElement } from 'react'

import {
  deriveHalftoneBounds,
  type HalftoneMark,
  type HalftoneParams,
} from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip, Section, Slider } from '../../shared/ui/index.tsx'

const MARKS: HalftoneMark[] = [
  'circle',
  'square',
  'diamond',
  'triangle',
  'hexagon',
  'polygon',
  'ring',
  'cross',
  'capsule',
]

export function HalftoneMarkSection({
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
    <Section title={t('halftone.section.mark')}>
      <div className="flex flex-wrap gap-1">
        {MARKS.map((m) => (
          <Chip key={m} active={params.mark === m} onClick={() => patch({ mark: m })}>
            {t(`halftone.mark.${m}`)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {(['size', 'density', 'threshold'] as const).map((m) => (
          <Chip key={m} active={params.toneMode === m} onClick={() => patch({ toneMode: m })}>
            {t(`halftone.toneMode.${m}`)}
          </Chip>
        ))}
      </div>
      <Slider
        label={t('halftone.minScale')}
        value={params.minScale}
        min={b.minScale.min}
        max={b.minScale.max}
        step={b.minScale.step}
        onChange={(v) => patch({ minScale: v })}
      />
      <Slider
        label={t('halftone.maxScale')}
        value={params.maxScale}
        min={b.maxScale.min}
        max={b.maxScale.max}
        step={b.maxScale.step}
        onChange={(v) => patch({ maxScale: v })}
      />
      {params.placement === 'stipple' && (
        <Slider
          label={t('halftone.stippleCount')}
          value={params.stippleCount}
          min={b.stippleCount.min}
          max={b.stippleCount.max}
          step={b.stippleCount.step}
          onChange={(v) => patch({ stippleCount: v })}
        />
      )}
      {params.placement === 'quadtree' && (
        <Slider
          label={t('halftone.quadtreeDepth')}
          value={params.quadtreeDepth}
          min={b.quadtreeDepth.min}
          max={b.quadtreeDepth.max}
          step={1}
          onChange={(v) => patch({ quadtreeDepth: v })}
        />
      )}
    </Section>
  )
}

export function HalftoneLineSection({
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
    cellSize: params.lineSpacing,
    grid: 'line',
    placement: params.placement,
  })
  return (
    <Section title={t('halftone.section.line')}>
      <Slider
        label={t('halftone.widthMin')}
        value={params.widthMin}
        min={b.widthMin.min}
        max={b.widthMin.max}
        step={b.widthMin.step}
        onChange={(v) => patch({ widthMin: v })}
      />
      <Slider
        label={t('halftone.widthMax')}
        value={params.widthMax}
        min={b.widthMax.min}
        max={b.widthMax.max}
        step={b.widthMax.step}
        onChange={(v) => patch({ widthMax: v })}
      />
      <Slider
        label={t('halftone.dropout')}
        value={params.dropout}
        min={b.dropout.min}
        max={b.dropout.max}
        step={b.dropout.step}
        onChange={(v) => patch({ dropout: v })}
      />
      <Slider
        label={t('halftone.waveAmp')}
        value={params.waveAmp}
        min={b.waveAmp.min}
        max={b.waveAmp.max}
        step={b.waveAmp.step}
        onChange={(v) => patch({ waveAmp: v })}
      />
      <Slider
        label={t('halftone.waveLen')}
        value={params.waveLen}
        min={b.waveLen.min}
        max={b.waveLen.max}
        step={b.waveLen.step}
        onChange={(v) => patch({ waveLen: v })}
      />
      <Slider
        label={t('halftone.warp')}
        value={params.warp}
        min={b.warp.min}
        max={b.warp.max}
        step={b.warp.step}
        onChange={(v) => patch({ warp: v })}
      />
    </Section>
  )
}
