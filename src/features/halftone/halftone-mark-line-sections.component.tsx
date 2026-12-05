import type { ReactElement } from 'react'

import {
  deriveHalftoneBounds,
  type HalftoneMark,
  type HalftoneMarkAlt,
  type HalftoneMarkAltPattern,
  type HalftoneParams,
} from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip, Section, Slider } from '../../shared/ui/index.tsx'
import { HalftoneChipGroup } from './halftone-chip-group.component.tsx'

const MARKS: HalftoneMark[] = [
  'circle',
  'square',
  'roundrect',
  'diamond',
  'triangle',
  'hexagon',
  'polygon',
  'ring',
  'cross',
  'capsule',
]
const ALTS: HalftoneMarkAlt[] = ['none', ...MARKS]
const ALT_PATTERNS: HalftoneMarkAltPattern[] = ['checker', 'row', 'column', 'random']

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
    <Section title={t('halftone.section.mark')} icon="glyph" defaultOpen>
      <HalftoneChipGroup label={t('halftone.group.markShape')}>
        {MARKS.map((m) => (
          <Chip
            key={m}
            active={params.mark === m}
            onClick={() => patch({ mark: m })}
            title={t(`halftone.mark.${m}.desc`)}
          >
            {t(`halftone.mark.${m}`)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.group.markAlt')}>
        {ALTS.map((m) => (
          <Chip
            key={m}
            active={params.markAlt === m}
            onClick={() => patch({ markAlt: m })}
            title={m === 'none' ? t('halftone.markAlt.none.desc') : t(`halftone.mark.${m}.desc`)}
          >
            {m === 'none' ? t('halftone.markAlt.none') : t(`halftone.mark.${m}`)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      {params.markAlt !== 'none' && (
        <HalftoneChipGroup label={t('halftone.group.markAltPattern')}>
          {ALT_PATTERNS.map((p) => (
            <Chip
              key={p}
              active={params.markAltPattern === p}
              onClick={() => patch({ markAltPattern: p })}
              title={t(`halftone.markAltPattern.${p}.desc`)}
            >
              {t(`halftone.markAltPattern.${p}`)}
            </Chip>
          ))}
        </HalftoneChipGroup>
      )}
      <HalftoneChipGroup label={t('halftone.group.toneMode')}>
        {(['size', 'density', 'threshold'] as const).map((m) => (
          <Chip
            key={m}
            active={params.toneMode === m}
            onClick={() => patch({ toneMode: m })}
            title={t(`halftone.toneMode.${m}.desc`)}
          >
            {t(`halftone.toneMode.${m}`)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.group.markSize')} layout="stack">
        <Slider
          label={t('halftone.minScale')}
          title={t('halftone.minScale.desc')}
          value={params.minScale}
          min={b.minScale.min}
          max={b.minScale.max}
          step={b.minScale.step}
          onChange={(v) => patch({ minScale: v })}
        />
        <Slider
          label={t('halftone.maxScale')}
          title={t('halftone.maxScale.desc')}
          value={params.maxScale}
          min={b.maxScale.min}
          max={b.maxScale.max}
          step={b.maxScale.step}
          onChange={(v) => patch({ maxScale: v })}
        />
        <Slider
          label={t('halftone.cornerRound')}
          title={t('halftone.cornerRound.desc')}
          value={params.cornerRound}
          min={b.cornerRound.min}
          max={b.cornerRound.max}
          step={b.cornerRound.step}
          onChange={(v) => patch({ cornerRound: v })}
        />
        {params.placement === 'stipple' && (
          <Slider
            label={t('halftone.stippleCount')}
            title={t('halftone.stippleCount.desc')}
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
            title={t('halftone.quadtreeDepth.desc')}
            value={params.quadtreeDepth}
            min={b.quadtreeDepth.min}
            max={b.quadtreeDepth.max}
            step={1}
            onChange={(v) => patch({ quadtreeDepth: v })}
          />
        )}
      </HalftoneChipGroup>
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
    cellSize: params.grid === 'ring' ? params.cellSize : params.lineSpacing,
    grid: params.grid === 'ring' ? 'ring' : 'line',
    placement: params.placement,
  })
  return (
    <Section title={t('halftone.section.line')} icon="brush" defaultOpen>
      <HalftoneChipGroup label={t('halftone.group.lineWidth')} layout="stack">
        <Slider
          label={t('halftone.widthMin')}
          title={t('halftone.widthMin.desc')}
          value={params.widthMin}
          min={b.widthMin.min}
          max={b.widthMin.max}
          step={b.widthMin.step}
          onChange={(v) => patch({ widthMin: v })}
        />
        <Slider
          label={t('halftone.widthMax')}
          title={t('halftone.widthMax.desc')}
          value={params.widthMax}
          min={b.widthMax.min}
          max={b.widthMax.max}
          step={b.widthMax.step}
          onChange={(v) => patch({ widthMax: v })}
        />
        <Slider
          label={t('halftone.dropout')}
          title={t('halftone.dropout.desc')}
          value={params.dropout}
          min={b.dropout.min}
          max={b.dropout.max}
          step={b.dropout.step}
          onChange={(v) => patch({ dropout: v })}
        />
        <Slider
          label={t('halftone.cornerRound')}
          title={t('halftone.cornerRound.desc')}
          value={params.cornerRound}
          min={b.cornerRound.min}
          max={b.cornerRound.max}
          step={b.cornerRound.step}
          onChange={(v) => patch({ cornerRound: v })}
        />
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.group.lineWarp')} layout="stack">
        {params.grid === 'line' && (
          <>
            <Slider
              label={t('halftone.waveAmp')}
              title={t('halftone.waveAmp.desc')}
              value={params.waveAmp}
              min={b.waveAmp.min}
              max={b.waveAmp.max}
              step={b.waveAmp.step}
              onChange={(v) => patch({ waveAmp: v })}
            />
            <Slider
              label={t('halftone.waveLen')}
              title={t('halftone.waveLen.desc')}
              value={params.waveLen}
              min={b.waveLen.min}
              max={b.waveLen.max}
              step={b.waveLen.step}
              onChange={(v) => patch({ waveLen: v })}
            />
          </>
        )}
        <Slider
          label={t('halftone.warp')}
          title={t('halftone.warp.desc')}
          value={params.warp}
          min={b.warp.min}
          max={b.warp.max}
          step={b.warp.step}
          onChange={(v) => patch({ warp: v })}
        />
      </HalftoneChipGroup>
    </Section>
  )
}
