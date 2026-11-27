/** Op stack + add menu for the Grid Author. */
import {
  RECIPE_OP_KINDS,
  recipeOpLabel,
  type RecipeOp,
  type RecipeOpKind,
} from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip } from '../../shared/ui/index.tsx'

const KIND_LABEL: Record<RecipeOpKind, string> = {
  orthoTracks: 'Ortho tracks',
  cellFills: 'Cell fills',
  squares: 'Squares',
  parallels: 'Parallels',
  spokes: 'Spokes',
  rings: 'Rings',
  seg: 'Segment',
  circle: 'Circle',
  poly: 'Polygon',
  hexLattice: 'Hex lattice',
  arrayRect: 'Rect array',
  arrayRadial: 'Radial array',
}

export function GridAuthorOps({
  layers,
  selected,
  onSelect,
  onAdd,
  onDelete,
  onMove,
}: {
  layers: readonly RecipeOp[]
  selected: number
  onSelect: (index: number) => void
  onAdd: (kind: RecipeOpKind) => void
  onDelete: () => void
  onMove: (dir: -1 | 1) => void
}) {
  const { t } = useI18n()
  const canEdit = selected >= 0 && selected < layers.length

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.stack')}
      </p>
      <ul className="border-line flex max-h-48 flex-col gap-0.5 overflow-y-auto rounded-md border p-1">
        {layers.length === 0 && (
          <li className="text-muted px-1.5 py-2 text-[10px]">{t('arrangement.author.empty')}</li>
        )}
        {layers.map((op, i) => (
          <li key={`${op.op}-${i}`}>
            <button
              type="button"
              aria-pressed={i === selected}
              onClick={() => onSelect(i)}
              className={`text-body w-full rounded px-1.5 py-1 text-left text-[11px] ${
                i === selected ? 'bg-accent-soft' : 'hover:bg-chip'
              }`}
            >
              <span className="text-muted mr-1.5">{i + 1}.</span>
              {recipeOpLabel(op)}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1">
        <Chip disabled={!canEdit} onClick={() => onMove(-1)}>
          {t('arrangement.author.up')}
        </Chip>
        <Chip disabled={!canEdit} onClick={() => onMove(1)}>
          {t('arrangement.author.down')}
        </Chip>
        <Chip disabled={!canEdit} onClick={onDelete}>
          {t('arrangement.author.delete')}
        </Chip>
      </div>
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.add')}
      </p>
      <div className="flex flex-wrap gap-1">
        {RECIPE_OP_KINDS.map((kind) => (
          <Chip key={kind} onClick={() => onAdd(kind)}>
            {KIND_LABEL[kind]}
          </Chip>
        ))}
      </div>
    </div>
  )
}
