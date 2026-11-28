import { useEffect, useRef, useState } from 'react'

import {
  arrangementGuidePrimitives,
  arrangementOverlayPath,
  boardSizeOf,
  DEFAULT_BOARD_SIZE,
  defaultsForGrid,
  GRIDS,
  gridById,
  guideTonesForGrid,
  isBinaryParam,
  MAX_BOARD_SIZE,
  MIN_BOARD_SIZE,
  paramsForGrid,
  type GridParamDef,
  type GuideToneChannel,
} from '../../engine/arrangement/index.ts'
import { isArrangementDoc } from '../../engine/core/doc.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { CheckRow, Chip, Section, Slider, TextField } from '../../shared/ui/index.tsx'
import {
  arrangementGuideToneFor,
  useStore,
  type ArrangementThumbCols,
} from '../../state/editor.store.ts'
import { ArrangementRecipeLib } from './arrangement-recipe-lib.component.tsx'

const THUMB_COLS: readonly ArrangementThumbCols[] = [1, 2, 3]
const THUMB_GRID: Record<ArrangementThumbCols, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
}
const THUMB_STROKE: Record<ArrangementThumbCols, number> = { 1: 2, 2: 1.6, 3: 1.25 }

function thumbPath(gridId: string, params?: Record<string, number>): string {
  const p = paramsForGrid(gridId, params ?? defaultsForGrid(gridId))
  return arrangementOverlayPath(
    arrangementGuidePrimitives({
      gridId,
      params: p,
      boardSize: DEFAULT_BOARD_SIZE,
      basis: [{ id: gridId, params: p }],
    }),
  )
}

const UNIT_FRAC_IDS = new Set([
  'inner',
  'innerNarrow',
  'round',
  'roundNarrow',
  'corner',
  'cornerNarrow',
  'cornerTl',
  'cornerTr',
  'cornerBr',
  'cornerBl',
  'smooth',
])

function ParamSliders({
  defs,
  values,
  onChange,
}: {
  defs: readonly GridParamDef[]
  values: Record<string, number>
  onChange: (id: string, v: number) => void
}) {
  const { t } = useI18n()
  // Hide wide/gutter/*Narrow when alt is off; hide step when alt is on.
  const altOn = (values['alt'] ?? 0) >= 0.5
  const continuousOn =
    (values['cornerStyle'] ?? 0) >= 0.5 || (values['cellCornerStyle'] ?? 0) >= 0.5
  const hasAlt = defs.some((x) => x.id === 'alt')
  const narrowIds = new Set(['wide', 'gutter', 'innerNarrow', 'roundNarrow', 'cornerNarrow'])
  const visible = defs.filter((d) => {
    if (narrowIds.has(d.id)) return altOn || !hasAlt
    if (d.id === 'step' && hasAlt) return !altOn
    // continuous intensity when any continuous corner mode is on
    if (d.id === 'smooth') return continuousOn
    // legacy circle-radius knobs stay hidden — inner/round/corner own the fill now
    if (d.id === 'radius' || d.id === 'radiusNarrow' || d.id === 'shape') return false
    return true
  })
  const labelFor = (d: GridParamDef): string => t(d.labelKey as 'arrangement.param.step')
  const pct = (v: number) => `${Math.round(v * 100)}%`
  return (
    <div className="flex flex-col gap-1.5">
      {visible.map((d) =>
        isBinaryParam(d) ? (
          <CheckRow
            key={d.id}
            label={labelFor(d)}
            checked={(values[d.id] ?? d.default) >= 0.5}
            onChange={(v) => onChange(d.id, v ? 1 : 0)}
          />
        ) : (
          <Slider
            key={d.id}
            label={labelFor(d)}
            value={values[d.id] ?? d.default}
            min={d.min}
            max={d.max}
            step={d.step}
            int={d.step >= 1}
            display={UNIT_FRAC_IDS.has(d.id) ? pct : undefined}
            onChange={(v) => onChange(d.id, v)}
          />
        ),
      )}
    </div>
  )
}

function GuideToneSliders({ gridId }: { gridId: string }) {
  const { t } = useI18n()
  const tones = useStore((s) => s.arrangementGuideTones)
  const setTone = useStore((s) => s.setArrangementGuideTone)
  const channels: readonly GuideToneChannel[] = guideTonesForGrid(gridId)
  const tone = arrangementGuideToneFor(tones, gridId)
  if (channels.length === 0) return null
  return (
    <div className="flex flex-col gap-1.5">
      <CheckRow
        label={t('arrangement.guides.show')}
        title={t('arrangement.guides.show.desc')}
        checked={tone.visible}
        onChange={(v) => setTone(gridId, { visible: v })}
      />
      {tone.visible && (
        <>
          <p className="text-muted text-[10px]">{t('arrangement.guides')}</p>
          {channels.map((ch) => (
            <Slider
              key={ch.role}
              label={t(ch.labelKey as 'arrangement.guides.tracks')}
              value={
                tone[ch.role === 'track' ? 'tracks' : ch.role === 'corner' ? 'corners' : 'centers']
              }
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                setTone(gridId, {
                  [ch.role === 'track' ? 'tracks' : ch.role === 'corner' ? 'corners' : 'centers']:
                    v,
                })
              }
            />
          ))}
        </>
      )}
    </div>
  )
}

function ArrangementLibraryThumbs({
  current,
  thumbCols,
  onThumbCols,
  onSelect,
}: {
  current: string
  thumbCols: ArrangementThumbCols
  onThumbCols: (n: ArrangementThumbCols) => void
  onSelect: (gridId: string) => void
}) {
  const { t } = useI18n()
  const gridClass = `grid ${THUMB_GRID[thumbCols]} gap-1.5`
  const strokeW = THUMB_STROKE[thumbCols]
  return (
    <>
      <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px]">
        <span>{t('arrangement.thumbCols')}</span>
        <div className="flex flex-wrap gap-1">
          {THUMB_COLS.map((n) => (
            <Chip key={n} active={thumbCols === n} onClick={() => onThumbCols(n)}>
              {t(`arrangement.thumbCols.${n}` as 'arrangement.thumbCols.1')}
            </Chip>
          ))}
        </div>
      </div>
      <div className={gridClass}>
        {GRIDS.map((g) => {
          const active = g.id === current
          const d = thumbPath(g.id)
          return (
            <button
              key={g.id}
              type="button"
              title={g.hint}
              aria-pressed={active}
              onClick={() => onSelect(g.id)}
              className={`bg-chip hover:bg-chip/80 flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors ${
                active ? 'border-fg' : 'border-transparent'
              }`}
            >
              <svg viewBox="0 0 240 240" className="text-muted aspect-square w-full" aria-hidden>
                <path d={d} fill="none" stroke="currentColor" strokeWidth={strokeW} />
              </svg>
              <span className="text-body truncate text-[9px] leading-tight">{g.name}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

function ArrangementUserGrids({
  userGrids,
  thumbCols,
  onSelect,
  onDelete,
}: {
  userGrids: readonly { id: string; name: string; baseId: string; params: Record<string, number> }[]
  thumbCols: ArrangementThumbCols
  onSelect: (baseId: string, params: Record<string, number>) => void
  onDelete: (id: string) => void
}) {
  const { t } = useI18n()
  if (userGrids.length === 0) return null
  const gridClass = `grid ${THUMB_GRID[thumbCols]} gap-1.5`
  const strokeW = THUMB_STROKE[thumbCols]
  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted text-[10px]">{t('arrangement.userGrids')}</p>
      <div className={gridClass}>
        {userGrids.map((u) => (
          <div
            key={u.id}
            className="bg-chip relative flex flex-col gap-1 rounded-md border border-transparent p-1.5"
          >
            <button
              type="button"
              title={u.name}
              onClick={() => onSelect(u.baseId, u.params)}
              className="flex flex-col gap-1 text-left"
            >
              <svg viewBox="0 0 240 240" className="text-muted aspect-square w-full" aria-hidden>
                <path
                  d={thumbPath(u.baseId, u.params)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={strokeW}
                />
              </svg>
              <span className="text-body truncate text-[9px] leading-tight">{u.name}</span>
            </button>
            <button
              type="button"
              className="text-muted hover:text-body absolute top-0.5 right-0.5 text-[9px]"
              title={t('arrangement.deleteUser')}
              onClick={() => onDelete(u.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function ArrangementSaveRow({ defaultName }: { defaultName: string }) {
  const { t } = useI18n()
  const saveArrangementUserGrid = useStore((s) => s.saveArrangementUserGrid)
  const [saveName, setSaveName] = useState('')
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      <div className="min-w-0 flex-1">
        <TextField
          value={saveName}
          placeholder={t('arrangement.saveName')}
          onChange={setSaveName}
        />
      </div>
      <button
        type="button"
        className="border-line bg-chip text-body hover:border-chip-line rounded-md border px-2 py-1 text-[10px]"
        onClick={() => {
          saveArrangementUserGrid(saveName || defaultName)
          setSaveName('')
        }}
      >
        {t('arrangement.saveUser')}
      </button>
    </div>
  )
}

/** Grid library picker + live param editors for CreateX-style arrangement documents. */
export function ArrangementSection() {
  const { t } = useI18n()
  const doc = useStore((s) => s.doc)
  const setArrangementGrid = useStore((s) => s.setArrangementGrid)
  const setArrangementParams = useStore((s) => s.setArrangementParams)
  const setArrangementBoardSize = useStore((s) => s.setArrangementBoardSize)
  const deleteArrangementUserGrid = useStore((s) => s.deleteArrangementUserGrid)
  const thumbCols = useStore((s) => s.arrangementThumbCols)
  const setThumbCols = useStore((s) => s.setArrangementThumbCols)
  const draftRef = useRef<Record<string, number>>({})
  const [draftParams, setDraftParams] = useState<Record<string, number> | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const arrangement = isArrangementDoc(doc) ? doc.arrangement : undefined
  const current = arrangement?.gridId ?? ''
  const params = arrangement?.params ?? {}
  const paramKey = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join(',')

  useEffect(() => {
    setDraftParams(null)
    draftRef.current = {}
    if (debounceRef.current) clearTimeout(debounceRef.current)
  }, [current, paramKey])

  if (!arrangement) return null

  const boardSize = boardSizeOf(arrangement)
  const def = gridById(current)
  const sliderValues = draftParams ?? params

  const patchParam = (id: string, v: number) => {
    // master `corner` mirrors onto the four per-corner knobs for one-shot edits
    const mirrored =
      id === 'corner'
        ? { corner: v, cornerTl: v, cornerTr: v, cornerBr: v, cornerBl: v }
        : { [id]: v }
    const next = { ...(draftParams ?? params), ...mirrored }
    setDraftParams(next)
    draftRef.current = next
    if (debounceRef.current) clearTimeout(debounceRef.current)
    // binary toggles commit immediately; sliders wait so drag remesh stays responsive
    const defn = def.params?.find((d) => d.id === id)
    const delay = defn && isBinaryParam(defn) ? 0 : 140
    debounceRef.current = setTimeout(() => {
      const live = draftRef.current
      if (id === 'corner') {
        const c = live['corner'] ?? v
        setArrangementParams({
          corner: c,
          cornerTl: live['cornerTl'] ?? c,
          cornerTr: live['cornerTr'] ?? c,
          cornerBr: live['cornerBr'] ?? c,
          cornerBl: live['cornerBl'] ?? c,
        })
        return
      }
      setArrangementParams({ [id]: live[id] ?? v })
    }, delay)
  }

  return (
    <Section title={t('arrangement.section')} icon="canvas">
      <p className="text-muted text-[10px] leading-snug">{t('arrangement.hint')}</p>
      <Slider
        label={t('arrangement.boardSize')}
        title={t('arrangement.boardSize.desc')}
        value={boardSize}
        min={MIN_BOARD_SIZE}
        max={MAX_BOARD_SIZE}
        step={1}
        int
        display={(v) => `${v}×${v}`}
        onChange={setArrangementBoardSize}
      />
      <ArrangementLibraryThumbs
        current={current}
        thumbCols={thumbCols}
        onThumbCols={setThumbCols}
        onSelect={(id) => setArrangementGrid(id)}
      />
      <ArrangementUserGrids
        userGrids={arrangement.userGrids ?? []}
        thumbCols={thumbCols}
        onSelect={(baseId, p) => setArrangementGrid(baseId, p)}
        onDelete={deleteArrangementUserGrid}
      />
      <ArrangementRecipeLib
        currentId={current}
        onSelect={(id) => setArrangementGrid(id)}
        thumb={(id) => thumbPath(id)}
      />
      <p className="text-body text-[10px] font-medium">{def.name}</p>
      {def.params && def.params.length > 0 && (
        <ParamSliders defs={def.params} values={sliderValues} onChange={patchParam} />
      )}
      <GuideToneSliders gridId={current} />
      <ArrangementSaveRow defaultName={def.name} />
    </Section>
  )
}
