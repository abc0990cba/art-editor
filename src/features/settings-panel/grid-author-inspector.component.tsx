/** Per-op parameter inspector for the selected Grid Author element. */
import type { RecipeOp } from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { TextField } from '../../shared/ui/index.tsx'
import { OpFields } from './grid-author-fields.component.tsx'
import { GridAuthorMetaFields } from './grid-author-meta-fields.component.tsx'

export function GridAuthorInspector({
  op,
  onChange,
}: {
  op: RecipeOp | null
  onChange: (next: RecipeOp) => void
}) {
  const { t } = useI18n()
  if (!op) {
    return <p className="text-muted text-[10px]">{t('arrangement.author.pick')}</p>
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p className="text-muted text-[10px] tracking-wide uppercase">
          {t('arrangement.author.inspector')}
        </p>
        <TextField
          value={op.label ?? ''}
          placeholder={t('arrangement.author.label')}
          onChange={(label) => onChange({ ...op, label: label.slice(0, 32) })}
        />
        <OpFields op={op} onChange={onChange} />
      </div>
      <GridAuthorMetaFields op={op} onChange={onChange} />
    </div>
  )
}
