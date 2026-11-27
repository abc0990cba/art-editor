/** Stamp sub-fields for array ops in the Grid Author. */
import type { RecipeStampOp } from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { AuthorNum } from './grid-author-num.component.tsx'

function patchStamp(stamp: RecipeStampOp, patch: Partial<RecipeStampOp>): RecipeStampOp {
  return { ...stamp, ...patch } as RecipeStampOp
}

export function StampFields({
  stamp,
  onChange,
}: {
  stamp: RecipeStampOp
  onChange: (s: RecipeStampOp) => void
}) {
  const { t } = useI18n()
  if (stamp.op === 'circle') {
    return (
      <>
        <p className="text-muted text-[10px]">{t('arrangement.author.stamp')}</p>
        <AuthorNum
          label="cx"
          value={stamp.cx}
          min={0}
          max={240}
          onChange={(cx) => onChange({ ...stamp, cx })}
        />
        <AuthorNum
          label="cy"
          value={stamp.cy}
          min={0}
          max={240}
          onChange={(cy) => onChange({ ...stamp, cy })}
        />
        <AuthorNum
          label="r"
          value={stamp.r}
          min={1}
          max={120}
          onChange={(r) => onChange({ ...stamp, r })}
        />
      </>
    )
  }
  if (stamp.op === 'seg') {
    return (
      <>
        <p className="text-muted text-[10px]">{t('arrangement.author.stamp')}</p>
        <AuthorNum
          label="x1"
          value={stamp.x1}
          min={0}
          max={240}
          onChange={(x1) => onChange({ ...stamp, x1 })}
        />
        <AuthorNum
          label="y1"
          value={stamp.y1}
          min={0}
          max={240}
          onChange={(y1) => onChange({ ...stamp, y1 })}
        />
        <AuthorNum
          label="x2"
          value={stamp.x2}
          min={0}
          max={240}
          onChange={(x2) => onChange({ ...stamp, x2 })}
        />
        <AuthorNum
          label="y2"
          value={stamp.y2}
          min={0}
          max={240}
          onChange={(y2) => onChange({ ...stamp, y2 })}
        />
      </>
    )
  }
  if (stamp.op === 'spokes') {
    return (
      <>
        <p className="text-muted text-[10px]">{t('arrangement.author.stamp')}</p>
        <AuthorNum
          label="count"
          value={stamp.count ?? 8}
          min={2}
          max={36}
          onChange={(count) => onChange(patchStamp(stamp, { count }))}
        />
      </>
    )
  }
  if (stamp.op === 'rings') {
    return (
      <>
        <p className="text-muted text-[10px]">{t('arrangement.author.stamp')}</p>
        <AuthorNum
          label="step"
          value={stamp.step ?? 15}
          min={4}
          max={80}
          onChange={(step) => onChange(patchStamp(stamp, { step }))}
        />
        <AuthorNum
          label="count"
          value={stamp.count ?? 4}
          min={1}
          max={24}
          onChange={(count) => onChange(patchStamp(stamp, { count }))}
        />
      </>
    )
  }
  return (
    <p className="text-muted text-[10px]">
      {t('arrangement.author.stamp')}: {stamp.op}
    </p>
  )
}
