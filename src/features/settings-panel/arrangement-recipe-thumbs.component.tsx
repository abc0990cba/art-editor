/** Custom recipe grid thumbnails with edit/delete affordances. */
import { isRecipeGridId, type GridRecipe } from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'

export function ArrangementRecipeThumbs({
  customs,
  currentId,
  busy,
  thumb,
  onSelect,
  onEdit,
  onRemove,
}: {
  customs: readonly { id: string; name: string; hint: string }[]
  currentId: string
  busy: boolean
  thumb: (gridId: string) => string
  onSelect: (gridId: string) => void
  onEdit: (id: string) => void
  onRemove: (id: string) => void
}) {
  const { t } = useI18n()
  if (customs.length === 0) return null
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {customs.map((g) => (
        <div key={g.id} className="bg-chip relative flex flex-col gap-1 rounded-md p-1.5">
          <button
            type="button"
            title={g.hint}
            aria-pressed={g.id === currentId}
            onClick={() => onSelect(g.id)}
            className={`flex flex-col gap-1 text-left ${g.id === currentId ? 'ring-fg ring-1' : ''}`}
          >
            <svg viewBox="0 0 240 240" className="text-muted aspect-square w-full" aria-hidden>
              <path d={thumb(g.id)} fill="none" stroke="currentColor" strokeWidth={1.6} />
            </svg>
            <span className="text-body truncate text-[9px] leading-tight">{g.name}</span>
          </button>
          {isRecipeGridId(g.id) && (
            <div className="absolute top-0.5 right-0.5 flex gap-0.5">
              <button
                type="button"
                className="text-muted hover:text-body text-[9px]"
                title={t('arrangement.author.edit')}
                disabled={busy}
                onClick={() => onEdit(g.id)}
              >
                ✎
              </button>
              <button
                type="button"
                className="text-muted hover:text-body text-[9px]"
                title={t('arrangement.deleteUser')}
                disabled={busy}
                onClick={() => onRemove(g.id)}
              >
                ×
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export type RecipeAuthorDraft = GridRecipe | 'blank'
