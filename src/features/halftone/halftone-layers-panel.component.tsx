import type { ReactElement, ReactNode } from 'react'

import type { HalftoneLayer } from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip, Section } from '../../shared/ui/index.tsx'
import { Tooltip } from '../../shared/ui/tooltip.component.tsx'
import { useStore } from '../../state/editor.store.ts'
import type { HalftoneMaskTool } from '../../state/halftone.slice.ts'
import { HalftoneChipGroup } from './halftone-chip-group.component.tsx'

const eyeIcon = (
  <svg
    viewBox="0 0 16 16"
    className="h-3.5 w-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
  >
    <path d="M1.8 8s2.2-3.8 6.2-3.8S14.2 8 14.2 8s-2.2 3.8-6.2 3.8S1.8 8 1.8 8z" />
    <circle cx="8" cy="8" r="1.7" />
  </svg>
)
const eyeOffIcon = (
  <svg
    viewBox="0 0 16 16"
    className="h-3.5 w-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
  >
    <path d="M3 3l10 10M6.2 6.3A1.9 1.9 0 008 9.9M4.4 4.6C2.6 5.9 1.8 8 1.8 8s2.2 3.8 6.2 3.8c1 0 1.9-.2 2.7-.6M7 4.3c.3 0 .7-.1 1-.1 4 0 6.2 3.8 6.2 3.8s-.5.9-1.5 1.9" />
  </svg>
)

function effectLabel(layer: HalftoneLayer): string {
  if (layer.params.placement === 'lattice') {
    return `${layer.params.grid} · ${layer.params.mark}`
  }
  return layer.params.placement
}

/** Regions + mask tools for the halftone workspace. */
export function HalftoneLayersPanel(): ReactElement {
  const { t } = useI18n()
  const hasSource = useStore((s) => s.halftoneSource != null)
  const layers = useStore((s) => s.halftoneLayers)
  const activeId = useStore((s) => s.halftoneActiveLayerId)
  const guideMode = useStore((s) => s.halftoneGuideMode)
  const maskTool = useStore((s) => s.halftoneMaskTool)
  const maskMode = useStore((s) => s.halftoneMaskMode)
  const editing = useStore((s) => s.halftoneMaskEditing)
  const setActive = useStore((s) => s.setHalftoneActiveLayer)
  const removeLayer = useStore((s) => s.removeHalftoneLayer)
  const duplicateLayer = useStore((s) => s.duplicateHalftoneLayer)
  const patchMeta = useStore((s) => s.patchHalftoneLayerMeta)
  const setEditing = useStore((s) => s.setHalftoneMaskEditing)
  const setTool = useStore((s) => s.setHalftoneMaskTool)
  const setMode = useStore((s) => s.setHalftoneMaskMode)
  const clearMask = useStore((s) => s.clearHalftoneActiveMask)
  const invertMask = useStore((s) => s.invertHalftoneActiveMask)
  const fillMask = useStore((s) => s.fillHalftoneActiveMask)
  const maskRest = useStore((s) => s.maskRestAsNewLayer)
  const beginDraw = useStore((s) => s.beginDrawRegion)
  const cancelDraw = useStore((s) => s.cancelDrawRegion)
  const splitStrips = useStore((s) => s.splitVerticalStrips)
  const drawing = guideMode === 'draw-region'
  const active = layers.find((l) => l.id === activeId) ?? layers[0]

  return (
    <Section title={t('halftone.section.regions')} icon="layers" defaultOpen>
      <div className="flex items-start gap-1">
        <p className="text-muted text-overline min-w-0 flex-1 leading-snug">
          {t('halftone.guide.blurb')}
        </p>
        <HelpTip label={t('halftone.guide.help')} />
      </div>

      {active && (
        <div className="border-accent-line bg-accent-soft rounded-md border px-2 py-1.5">
          <p className="text-accent-text text-overline tracking-wide uppercase">
            {t('halftone.guide.active')}
          </p>
          <p className="text-body truncate text-xs font-medium">{active.name}</p>
          <p className="text-muted text-overline truncate uppercase">{effectLabel(active)}</p>
        </div>
      )}

      {drawing ? (
        <div className="border-accent-line bg-accent-soft flex flex-col gap-1 rounded-md border p-2">
          <p className="text-accent-text text-label leading-snug">{t('halftone.guide.drawing')}</p>
          <Chip onClick={() => cancelDraw()}>{t('halftone.guide.cancel')}</Chip>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">
          <Chip
            disabled={!hasSource}
            onClick={() => beginDraw()}
            title={t('halftone.guide.draw.desc')}
          >
            {t('halftone.guide.draw')}
          </Chip>
          <Chip
            disabled={!hasSource}
            onClick={() => maskRest()}
            title={t('halftone.layer.maskRest.desc')}
          >
            {t('halftone.layer.maskRest')}
          </Chip>
          <Chip
            disabled={!hasSource}
            onClick={() => splitStrips(2)}
            title={t('halftone.guide.split2.desc')}
          >
            {t('halftone.guide.split2')}
          </Chip>
          <Chip
            disabled={!hasSource}
            onClick={() => splitStrips(3)}
            title={t('halftone.guide.split3.desc')}
          >
            {t('halftone.guide.split3')}
          </Chip>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <p className="text-muted text-overline px-0.5 tracking-wide uppercase">
          {t('halftone.guide.regionsList')}
        </p>
        {[...layers].reverse().map((layer) => (
          <LayerRow
            key={layer.id}
            layer={layer}
            active={layer.id === activeId}
            onSelect={() => setActive(layer.id)}
            onToggleVisible={() => patchMeta(layer.id, { visible: !layer.visible })}
            onDuplicate={() => duplicateLayer(layer.id)}
            onRemove={() => removeLayer(layer.id)}
            canRemove={layers.length > 1}
          />
        ))}
      </div>

      <MaskToolsBlock
        editing={editing}
        drawing={drawing}
        maskTool={maskTool}
        maskMode={maskMode}
        setEditing={setEditing}
        setTool={setTool}
        setMode={setMode}
        fillMask={fillMask}
        clearMask={clearMask}
        invertMask={invertMask}
      />
    </Section>
  )
}

function MaskToolsBlock({
  editing,
  drawing,
  maskTool,
  maskMode,
  setEditing,
  setTool,
  setMode,
  fillMask,
  clearMask,
  invertMask,
}: {
  editing: boolean
  drawing: boolean
  maskTool: HalftoneMaskTool
  maskMode: 'replace' | 'add' | 'subtract'
  setEditing: (on: boolean) => void
  setTool: (tool: HalftoneMaskTool) => void
  setMode: (mode: 'replace' | 'add' | 'subtract') => void
  fillMask: () => void
  clearMask: () => void
  invertMask: () => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <>
      <div className="flex flex-wrap gap-1">
        <Chip
          active={editing && !drawing}
          onClick={() => setEditing(!editing)}
          title={t('halftone.mask.edit.desc')}
        >
          {t('halftone.mask.edit')}
        </Chip>
        <Chip onClick={() => fillMask()} title={t('halftone.mask.fill.desc')}>
          {t('halftone.mask.fill')}
        </Chip>
        <Chip onClick={() => clearMask()} title={t('halftone.mask.clear.desc')}>
          {t('halftone.mask.clear')}
        </Chip>
        <Chip onClick={() => invertMask()} title={t('halftone.mask.invert.desc')}>
          {t('halftone.mask.invert')}
        </Chip>
      </div>
      <HalftoneChipGroup label={t('halftone.mask.tool')}>
        {(
          [
            ['lasso', 'halftone.mask.lasso'],
            ['ellipse', 'halftone.mask.ellipse'],
            ['rect', 'halftone.mask.rect'],
            ['polygon', 'halftone.mask.polygon'],
          ] as const
        ).map(([id, key]) => (
          <Chip
            key={id}
            active={maskTool === id}
            onClick={() => setTool(id)}
            title={t(`halftone.mask.${id}.desc` as 'halftone.mask.lasso.desc')}
          >
            {t(key)}
          </Chip>
        ))}
      </HalftoneChipGroup>
      <HalftoneChipGroup label={t('halftone.mask.mode')}>
        {(
          [
            ['replace', 'halftone.mask.mode.replace'],
            ['add', 'halftone.mask.mode.add'],
            ['subtract', 'halftone.mask.mode.subtract'],
          ] as const
        ).map(([id, key]) => (
          <Chip
            key={id}
            active={maskMode === id}
            onClick={() => setMode(id)}
            title={t(`halftone.mask.mode.${id}.desc` as 'halftone.mask.mode.replace.desc')}
          >
            {t(key)}
          </Chip>
        ))}
      </HalftoneChipGroup>
    </>
  )
}

function HelpTip({ label }: { label: string }): ReactElement {
  return (
    <Tooltip label={label} side="left">
      <button
        type="button"
        className="text-muted hover:text-body border-line bg-chip flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-medium"
        aria-label={label}
      >
        ?
      </button>
    </Tooltip>
  )
}

function LayerRow({
  layer,
  active,
  onSelect,
  onToggleVisible,
  onDuplicate,
  onRemove,
  canRemove,
}: {
  layer: HalftoneLayer
  active: boolean
  onSelect: () => void
  onToggleVisible: () => void
  onDuplicate: () => void
  onRemove: () => void
  canRemove: boolean
}): ReactElement {
  const { t } = useI18n()
  return (
    <div
      className={`border-line flex items-center gap-1 rounded-md border px-1 py-0.5 transition ${
        active ? 'border-accent-line bg-accent-soft' : 'hover:bg-chip-active'
      }`}
    >
      <IconHit
        label={layer.visible ? t('halftone.layer.hide') : t('halftone.layer.show')}
        onClick={onToggleVisible}
        muted={!layer.visible}
      >
        {layer.visible ? eyeIcon : eyeOffIcon}
      </IconHit>
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
      >
        <span
          className="border-line h-3.5 w-3.5 shrink-0 rounded-full border"
          style={{ background: layer.params.ink }}
        />
        <span className="min-w-0 flex-1">
          <span className="text-body block truncate text-xs">{layer.name}</span>
          <span className="text-muted text-overline block truncate tracking-wide uppercase">
            {effectLabel(layer)}
          </span>
        </span>
        {active && (
          <span className="text-accent-text text-overline shrink-0 tracking-wide uppercase">
            {t('halftone.guide.activeChip')}
          </span>
        )}
      </button>
      <IconHit label={t('halftone.layer.duplicate')} onClick={onDuplicate}>
        ⎘
      </IconHit>
      <IconHit label={t('halftone.layer.delete')} onClick={onRemove} disabled={!canRemove} danger>
        ✕
      </IconHit>
    </div>
  )
}

function IconHit({
  label,
  onClick,
  children,
  muted,
  disabled,
  danger,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  muted?: boolean
  disabled?: boolean
  danger?: boolean
}): ReactElement {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs disabled:opacity-30 ${
          danger
            ? 'text-muted hover:text-red-400'
            : muted
              ? 'text-muted/50'
              : 'text-muted hover:text-body'
        }`}
      >
        {children}
      </button>
    </Tooltip>
  )
}
