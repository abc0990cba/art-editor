import { useRef, useState, type DragEvent, type ReactElement, type RefObject } from 'react'

import {
  canvasSizeFromBitmap,
  defaultCellSize,
  resetHalftoneParams,
  type HalftoneFit,
} from '../../engine/halftone/index.ts'
import type { ImportBitmap } from '../../engine/import/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { decodeImageFile } from '../../shared/lib/decode-image.util.ts'
import { download, stamp } from '../../shared/lib/file-download.util.ts'
import { ConfirmDialog } from '../../shared/ui/confirm-dialog.component.tsx'
import { Chip } from '../../shared/ui/index.tsx'
import { MobileSheet } from '../../shared/ui/mobile-sheet.component.tsx'
import { useStore } from '../../state/editor.store.ts'
import { HalftoneParamsPanel } from './halftone-params-panel.component.tsx'
import { HalftonePresets } from './halftone-presets.component.tsx'
import { HalftonePreview } from './halftone-preview.component.tsx'
import { HalftoneToolbar } from './halftone-toolbar.component.tsx'
import { useHalftoneRender } from './use-halftone-render.hook.ts'

function sizeFromBitmap(width: number, height: number, sampleResolution: number) {
  const size = canvasSizeFromBitmap(width, height, sampleResolution)
  const cell = defaultCellSize(size.outputWidth, size.outputHeight)
  return { ...size, cellSize: cell, lineSpacing: cell }
}

function fileSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
    .replaceAll(/^-+|-+$/g, '')
}

/** Halftone converter workspace: preset column, preview, params. Independent from the pixel Doc. */
export function HalftoneWorkspace(): ReactElement {
  const { t } = useI18n()
  useHalftoneRender()
  const source = useStore((s) => s.halftoneSource)
  const sourceName = useStore((s) => s.halftoneSourceName)
  const result = useStore((s) => s.halftoneResult)
  const status = useStore((s) => s.halftoneStatus)
  const error = useStore((s) => s.halftoneError)
  const params = useStore((s) => s.halftoneParams)
  const setHalftoneSource = useStore((s) => s.setHalftoneSource)
  const patchHalftoneParams = useStore((s) => s.patchHalftoneParams)
  const applyHalftoneParams = useStore((s) => s.applyHalftoneParams)
  const [panelOpen, setPanelOpen] = useState(false)
  const [presetsOpen, setPresetsOpen] = useState(false)
  const [clearConfirm, setClearConfirm] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const openFile = (file: File | Blob, name = ''): void => {
    void decodeImageFile(file, 4096)
      .then((bitmap) => {
        setHalftoneSource(bitmap, name)
        patchHalftoneParams(sizeFromBitmap(bitmap.width, bitmap.height, params.sampleResolution))
      })
      .catch(() => {
        /* ignore */
      })
  }

  const resetParams = (): void => {
    if (!source) {
      applyHalftoneParams(resetHalftoneParams({ fit: params.fit }))
      return
    }
    const size = canvasSizeFromBitmap(source.width, source.height, params.sampleResolution)
    const cell = defaultCellSize(size.outputWidth, size.outputHeight)
    applyHalftoneParams(
      resetHalftoneParams({
        ...size,
        cellSize: cell,
        lineSpacing: cell,
        sampleResolution: params.sampleResolution,
        fit: params.fit,
      }),
    )
  }

  const onDrop = (e: DragEvent): void => {
    e.preventDefault()
    setDragOver(false)
    const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (file) openFile(file, file.name)
  }

  const kb = result ? Math.max(1, Math.round(new Blob([result.svg]).size / 1024)) : 0
  const statusLine =
    status === 'rendering'
      ? t('halftone.rendering')
      : (error ?? (result ? `${result.stats.marks} · ${kb} KB · ${result.stats.ms} ms` : ''))

  return (
    <div
      className="relative flex min-h-0 flex-1"
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <aside className="border-line bg-panel hidden w-[200px] shrink-0 overflow-y-auto border-r lg:block">
        <HalftonePresets />
      </aside>
      <HalftoneMainColumn
        source={source}
        resultSvg={result?.svg ?? null}
        canvasW={params.outputWidth}
        canvasH={params.outputHeight}
        fit={params.fit}
        busy={status === 'rendering'}
        dragOver={dragOver}
        toolbar={{
          hasSource: !!source,
          hasResult: !!result,
          copied,
          fit: params.fit,
          statusLine,
          fileRef,
          onPickFile: (f) => openFile(f, f.name),
          onClear: () => setClearConfirm(true),
          onReset: resetParams,
          onFit: (fit) => patchHalftoneParams({ fit }),
          onPresets: () => setPresetsOpen(true),
          onParams: () => setPanelOpen(true),
          onCopy: () => {
            if (!result) return
            void navigator.clipboard.writeText(result.svg).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          },
          onExport: () => {
            if (!result) return
            download(
              new Blob([result.svg], { type: 'image/svg+xml' }),
              `halftone-${fileSlug(sourceName) || 'art'}-${stamp()}.svg`,
            )
          },
        }}
        onOpenClick={() => fileRef.current?.click()}
      />
      <aside className="border-line bg-panel hidden w-64 shrink-0 overflow-y-auto border-l lg:block">
        <HalftoneParamsPanel />
      </aside>
      {panelOpen && (
        <MobileSheet title={t('halftone.params')} onClose={() => setPanelOpen(false)}>
          <HalftoneParamsPanel />
        </MobileSheet>
      )}
      {presetsOpen && (
        <MobileSheet title={t('halftone.presets')} onClose={() => setPresetsOpen(false)}>
          <HalftonePresets />
        </MobileSheet>
      )}
      {clearConfirm && (
        <ConfirmDialog
          title={t('halftone.clearConfirmTitle')}
          message={t('halftone.clearConfirmBody')}
          confirmLabel={t('halftone.clear')}
          cancelLabel={t('import.cancel')}
          onConfirm={() => {
            setHalftoneSource(null)
            setClearConfirm(false)
          }}
          onClose={() => setClearConfirm(false)}
        />
      )}
    </div>
  )
}

function HalftoneMainColumn({
  source,
  resultSvg,
  canvasW,
  canvasH,
  fit,
  busy,
  dragOver,
  toolbar,
  onOpenClick,
}: {
  source: ImportBitmap | null
  resultSvg: string | null
  canvasW: number
  canvasH: number
  fit: HalftoneFit
  busy: boolean
  dragOver: boolean
  toolbar: {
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
  }
  onOpenClick: () => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <div className="bg-app relative flex min-w-0 flex-1 flex-col">
      <HalftoneToolbar
        hasSource={toolbar.hasSource}
        hasResult={toolbar.hasResult}
        copied={toolbar.copied}
        fit={toolbar.fit}
        statusLine={toolbar.statusLine}
        fileRef={toolbar.fileRef}
        onPickFile={toolbar.onPickFile}
        onClear={toolbar.onClear}
        onReset={toolbar.onReset}
        onFit={toolbar.onFit}
        onPresets={toolbar.onPresets}
        onParams={toolbar.onParams}
        onCopy={toolbar.onCopy}
        onExport={toolbar.onExport}
      />
      <div className="relative min-h-0 flex-1">
        {source ? (
          <HalftonePreview
            source={source}
            svg={resultSvg}
            canvasW={canvasW}
            canvasH={canvasH}
            fit={fit}
            busy={busy}
          />
        ) : (
          <div
            className={`text-muted flex h-full flex-col items-center justify-center gap-2 text-sm ${dragOver ? 'bg-chip/40' : ''}`}
          >
            <p>{t('halftone.dropHint')}</p>
            <Chip onClick={onOpenClick}>{t('halftone.open')}</Chip>
          </div>
        )}
      </div>
    </div>
  )
}
