/** Op stack with drag-and-drop reorder, per-row opacity + delete, and add menu. */
import { useState } from 'react'

import {
  RECIPE_OP_KINDS,
  recipeOpKindLabel,
  recipeOpLabel,
  type RecipeOp,
  type RecipeOpKind,
} from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip } from '../../shared/ui/index.tsx'

export function GridAuthorOps({
  layers,
  selected,
  onSelect,
  onAdd,
  onDeleteAt,
  onReorder,
  onOpacity,
}: {
  layers: readonly RecipeOp[]
  selected: number
  onSelect: (index: number) => void
  onAdd: (kind: RecipeOpKind) => void
  onDeleteAt: (index: number) => void
  onReorder: (from: number, to: number) => void
  onOpacity: (index: number, opacity: number) => void
}) {
  const { t } = useI18n()
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.stack')}
      </p>
      <ul className="border-line flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto rounded-md border p-1.5">
        {layers.length === 0 && (
          <li className="text-muted px-1.5 py-3 text-[10px]">{t('arrangement.author.empty')}</li>
        )}
        {layers.map((op, i) => (
          <li
            key={`${op.op}-${i}`}
            draggable
            onDragStart={() => setDragFrom(i)}
            onDragEnd={() => {
              setDragFrom(null)
              setDropAt(null)
            }}
            onDragOver={(e) => {
              if (dragFrom == null || dragFrom === i) return
              e.preventDefault()
              setDropAt(i)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragFrom != null && dragFrom !== i) onReorder(dragFrom, i)
              setDragFrom(null)
              setDropAt(null)
            }}
            className={`flex min-h-10 items-center gap-1.5 rounded-md px-1.5 py-1.5 ${
              i === selected ? 'bg-accent-soft' : 'hover:bg-chip'
            } ${dropAt === i ? 'ring-accent-line ring-1' : ''}`}
          >
            <span
              className="text-muted cursor-grab px-0.5 text-[13px] select-none active:cursor-grabbing"
              title={t('arrangement.author.drag')}
              aria-hidden
            >
              ⠿
            </span>
            <button
              type="button"
              aria-pressed={i === selected}
              onClick={() => onSelect(i)}
              className="text-body min-w-0 flex-1 truncate text-left text-[12px]"
            >
              {recipeOpLabel(op)}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={op.opacity ?? 1}
              title={t('arrangement.author.opacity')}
              aria-label={t('arrangement.author.opacity')}
              className="h-1.5 w-24 shrink-0 accent-current"
              onChange={(e) => onOpacity(i, Number(e.target.value))}
              onClick={(e) => e.stopPropagation()}
            />
            <button
              type="button"
              className="text-muted hover:text-body shrink-0 px-1.5 text-[14px]"
              title={t('arrangement.author.delete')}
              aria-label={t('arrangement.author.delete')}
              onClick={() => onDeleteAt(i)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.add')}
      </p>
      <div className="flex max-h-36 flex-wrap gap-1 overflow-y-auto">
        {RECIPE_OP_KINDS.map((kind) => (
          <Chip key={kind} onClick={() => onAdd(kind)}>
            {recipeOpKindLabel(kind)}
          </Chip>
        ))}
      </div>
    </div>
  )
}
