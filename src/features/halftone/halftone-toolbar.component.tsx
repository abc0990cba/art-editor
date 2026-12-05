import type { ReactElement, RefObject } from 'react'

import type { HalftoneFit } from '../../engine/halftone/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip } from '../../shared/ui/index.tsx'

const FITS: HalftoneFit[] = ['cover', 'contain', 'stretch']

/** Workspace toolbar chips for import / fit / reset / export / mobile drawers. */
export function HalftoneToolbar({
  hasSource,
  hasResult,
  copied,
  fit,
  statusLine,
  fileRef,
  onPickFile,
  onClear,
  onReset,
  onFit,
  onPresets,
  onParams,
  onCopy,
  onExport,
}: {
  hasSource: boolean
  hasResult: boolean
  copied: boolean
  fit: HalftoneFit
  statusLine: string
  fileRef: RefObject<HTMLInputElement | null>
  onPickFile: (file: File) => void
  onClear: () => void
  onReset: () => void
  onFit: (fit: HalftoneFit) => void
  onPresets: () => void
  onParams: () => void
  onCopy: () => void
  onExport: () => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <div className="border-line flex h-10 shrink-0 items-center gap-2 overflow-x-auto border-b px-2 max-lg:h-14">
      <Chip className="shrink-0 max-lg:min-h-11" onClick={() => fileRef.current?.click()}>
        {hasSource ? t('halftone.replace') : t('halftone.open')}
      </Chip>
      {hasSource && (
        <Chip className="shrink-0 max-lg:min-h-11" onClick={onClear}>
          {t('halftone.clear')}
        </Chip>
      )}
      <Chip className="shrink-0 max-lg:min-h-11" onClick={onReset} title={t('halftone.reset.desc')}>
        {t('halftone.reset')}
      </Chip>
      <span className="bg-line mx-0.5 hidden h-5 w-px shrink-0 sm:block" aria-hidden />
      {FITS.map((f) => (
        <Chip
          key={f}
          className="shrink-0 max-lg:min-h-11"
          active={fit === f}
          title={t(`halftone.fit.${f}.desc`)}
          onClick={() => onFit(f)}
        >
          {t(`halftone.fit.${f}`)}
        </Chip>
      ))}
      <Chip className="shrink-0 max-lg:min-h-11 lg:hidden" onClick={onPresets}>
        {t('halftone.presets')}
      </Chip>
      <Chip className="shrink-0 max-lg:min-h-11 lg:hidden" onClick={onParams}>
        {t('halftone.params')}
      </Chip>
      {hasResult && (
        <>
          <Chip className="shrink-0 max-lg:min-h-11" onClick={onCopy}>
            {copied ? t('halftone.copied') : t('halftone.copy')}
          </Chip>
          <Chip className="shrink-0 max-lg:min-h-11" onClick={onExport}>
            {t('halftone.export')}
          </Chip>
        </>
      )}
      <span className="text-muted ml-auto shrink-0 text-[10px]">{statusLine}</span>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onPickFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
