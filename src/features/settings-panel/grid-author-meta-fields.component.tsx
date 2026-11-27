/** Shared transform / symmetry fields for every Grid Author element. */
import {
  RECIPE_OP_SYM_MODES,
  type RecipeOp,
  type RecipeOpSym,
} from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip } from '../../shared/ui/index.tsx'
import { AuthorNum } from './grid-author-num.component.tsx'

const SYM_LABEL: Record<RecipeOpSym, string> = {
  none: 'None',
  mirrorX: 'Mirror H',
  mirrorY: 'Mirror V',
  quad: 'Quad',
  diag: 'Diagonal 8',
  radial: 'Radial',
}

export function GridAuthorMetaFields({
  op,
  onChange,
}: {
  op: RecipeOp
  onChange: (next: RecipeOp) => void
}) {
  const { t } = useI18n()
  const sym = op.sym ?? 'none'
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.transform')}
      </p>
      <AuthorNum
        label={t('arrangement.author.opacity')}
        value={op.opacity ?? 1}
        min={0}
        max={1}
        step={0.05}
        onChange={(opacity) => onChange({ ...op, opacity })}
      />
      <AuthorNum
        label={t('arrangement.author.rotation')}
        value={op.rotation ?? 0}
        min={0}
        max={359}
        onChange={(rotation) => onChange({ ...op, rotation })}
      />
      <AuthorNum
        label={t('arrangement.author.scale')}
        value={op.scale ?? 1}
        min={0.2}
        max={3}
        step={0.05}
        onChange={(scale) => onChange({ ...op, scale })}
      />
      <AuthorNum
        label={t('arrangement.author.shiftX')}
        value={op.shiftX ?? 0}
        min={-120}
        max={120}
        onChange={(shiftX) => onChange({ ...op, shiftX })}
      />
      <AuthorNum
        label={t('arrangement.author.shiftY')}
        value={op.shiftY ?? 0}
        min={-120}
        max={120}
        onChange={(shiftY) => onChange({ ...op, shiftY })}
      />
      <p className="text-muted text-[10px] tracking-wide uppercase">
        {t('arrangement.author.symmetry')}
      </p>
      <div className="flex flex-wrap gap-1">
        {RECIPE_OP_SYM_MODES.map((mode) => (
          <Chip key={mode} active={sym === mode} onClick={() => onChange({ ...op, sym: mode })}>
            {SYM_LABEL[mode]}
          </Chip>
        ))}
      </div>
      {sym === 'radial' && (
        <AuthorNum
          label={t('arrangement.author.folds')}
          value={op.folds ?? 6}
          min={3}
          max={24}
          onChange={(folds) => onChange({ ...op, folds })}
        />
      )}
    </div>
  )
}
