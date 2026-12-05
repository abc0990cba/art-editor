import type { ReactElement } from 'react'

import {
  deriveHalftoneBounds,
  type HalftoneGrid,
  type HalftoneParams,
  type HalftonePlacement,
} from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CheckRow, Chip, Section, Slider } from '../../shared/ui/index.tsx'
import { HalftoneChipGroup } from './halftone-chip-group.component.tsx'

const GRIDS: HalftoneGrid[] = [
  'square',
  'hex',
  'triangle',
  'radial',
  'phyllotaxis',
  'line',
  'ring',
  'column',
]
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
      <Section title={t('halftone.section.canvas')} icon="canvas">
        <Slider
          label={t('halftone.outputWidth')}
          title={t('halftone.outputWidth.desc')}
          value={params.outputWidth}
          min={b.canvas.w.min}
          max={b.canvas.w.max}
          step={b.canvas.w.step}
          onChange={(v) => patch({ outputWidth: v })}
        />
        <Slider
          label={t('halftone.outputHeight')}
          title={t('halftone.outputHeight.desc')}
          value={params.outputHeight}
          min={b.canvas.h.min}
          max={b.canvas.h.max}
          step={b.canvas.h.step}
          onChange={(v) => patch({ outputHeight: v })}
        />
        <Slider
          label={t('halftone.sampleResolution')}
          title={t('halftone.sampleResolution.desc')}
          value={params.sampleResolution}
          min={b.sampleResolution.min}
          max={b.sampleResolution.max}
          step={b.sampleResolution.step}
          onChange={(v) => patch({ sampleResolution: v })}
        />
      </Section>

      <Section title={t('halftone.section.tone')} icon="style" defaultOpen>
        <Slider
          label={t('halftone.blur')}
          title={t('halftone.blur.desc')}
          value={params.blur}
          min={b.blur.min}
          max={b.blur.max}
          step={b.blur.step}
          onChange={(v) => patch({ blur: v })}
        />
        <Slider
          label={t('halftone.gamma')}
          title={t('halftone.gamma.desc')}
          value={params.gamma}
          min={b.gamma.min}
          max={b.gamma.max}
          step={b.gamma.step}
          onChange={(v) => patch({ gamma: v })}
        />
        <Slider
          label={t('halftone.contrast')}
          title={t('halftone.contrast.desc')}
          value={params.contrast}
          min={b.contrast.min}
          max={b.contrast.max}
          step={b.contrast.step}
          onChange={(v) => patch({ contrast: v })}
        />
        <Slider
          label={t('halftone.black')}
          title={t('halftone.black.desc')}
          value={params.black}
          min={b.black.min}
          max={b.black.max}
          step={b.black.step}
          onChange={(v) => patch({ black: v })}
        />
        <Slider
          label={t('halftone.white')}
          title={t('halftone.white.desc')}
          value={params.white}
          min={b.white.min}
          max={b.white.max}
          step={b.white.step}
          onChange={(v) => patch({ white: v })}
        />
        <CheckRow
          label={t('halftone.autoTone')}
          title={t('halftone.autoTone.desc')}
          checked={params.autoTone}
          onChange={(v) => patch({ autoTone: v })}
        />
        <CheckRow
          label={t('halftone.normalize')}
          title={t('halftone.normalize.desc')}
          checked={params.normalize}
          onChange={(v) => patch({ normalize: v })}
        />
        <CheckRow
          label={t('halftone.invert')}
          title={t('halftone.invert.desc')}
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
  const ribbon = params.grid === 'line' || params.grid === 'ring'
  return (
    <Section title={t('halftone.section.grid')} icon="grid" defaultOpen>
      <HalftoneChipGroup label={t('halftone.group.placement')}>
        {PLACES.map((p) => (
          <Chip
            key={p}
            active={params.placement === p}
            onClick={() => patch({ placement: p })}
            title={t(`halftone.placement.${p}.desc`)}
          >
            {t(`halftone.placement.${p}`)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.group.lattice')}>
        {GRIDS.map((g) => (
          <Chip
            key={g}
            active={params.grid === g}
            onClick={() =>
              patch(
                g === 'line' || g === 'ring'
                  ? { grid: g, lineSpacing: params.cellSize, placement: 'lattice' }
                  : // Lattice grids only run when placement is lattice (stipple/quadtree ignore grid).
                    { grid: g, placement: 'lattice' },
              )
            }
            title={t(`halftone.grid.${g}.desc`)}
          >
            {t(`halftone.grid.${g}`)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.group.spacing')} layout="stack">
        <Slider
          label={t('halftone.cellSize')}
          title={t('halftone.cellSize.desc')}
          value={ribbon ? params.lineSpacing : params.cellSize}
          min={ribbon ? b.lineSpacing.min : b.cellSize.min}
          max={ribbon ? b.lineSpacing.max : b.cellSize.max}
          step={0.5}
          onChange={(v) => patch(ribbon ? { lineSpacing: v, cellSize: v } : { cellSize: v })}
        />
        <Slider
          label={t('halftone.angle')}
          title={t('halftone.angle.desc')}
          value={params.angle}
          min={b.angle.min}
          max={b.angle.max}
          step={b.angle.step}
          onChange={(v) => patch({ angle: v })}
        />
        <Slider
          label={t('halftone.jitter')}
          title={t('halftone.jitter.desc')}
          value={params.jitter}
          min={b.jitter.min}
          max={b.jitter.max}
          step={b.jitter.step}
          onChange={(v) => patch({ jitter: v })}
        />
      </HalftoneChipGroup>
    </Section>
  )
}
