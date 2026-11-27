/** Inspector fields for wave and spiral. */
import type { RecipeOp } from '../../engine/arrangement/index.ts'
import { AuthorNum } from './grid-author-num.component.tsx'

export function CurveFields({
  op,
  onChange,
}: {
  op: RecipeOp
  onChange: (next: RecipeOp) => void
}) {
  if (op.op === 'wave') {
    return (
      <>
        <AuthorNum
          label="amplitude"
          value={op.amplitude}
          min={1}
          max={80}
          onChange={(amplitude) => onChange({ ...op, amplitude })}
        />
        <AuthorNum
          label="wavelength"
          value={op.wavelength}
          min={8}
          max={160}
          onChange={(wavelength) => onChange({ ...op, wavelength })}
        />
        <AuthorNum
          label="angle"
          value={op.angle ?? 0}
          min={0}
          max={179}
          onChange={(angle) => onChange({ ...op, angle })}
        />
        <AuthorNum
          label="count"
          value={op.count ?? 5}
          min={1}
          max={16}
          onChange={(count) => onChange({ ...op, count })}
        />
        <AuthorNum
          label="phase"
          value={op.phase ?? 0}
          min={0}
          max={359}
          onChange={(phase) => onChange({ ...op, phase })}
        />
        <AuthorNum
          label="step"
          value={op.step ?? 28}
          min={4}
          max={80}
          onChange={(step) => onChange({ ...op, step })}
        />
      </>
    )
  }
  if (op.op === 'spiral') {
    return (
      <>
        <AuthorNum
          label="turns"
          value={op.turns}
          min={0.5}
          max={12}
          step={0.5}
          onChange={(turns) => onChange({ ...op, turns })}
        />
        <AuthorNum
          label="spacing"
          value={op.spacing}
          min={2}
          max={40}
          onChange={(spacing) => onChange({ ...op, spacing })}
        />
        <AuthorNum
          label="cx"
          value={op.cx ?? 120}
          min={0}
          max={240}
          onChange={(cx) => onChange({ ...op, cx })}
        />
        <AuthorNum
          label="cy"
          value={op.cy ?? 120}
          min={0}
          max={240}
          onChange={(cy) => onChange({ ...op, cy })}
        />
        <AuthorNum
          label="phase"
          value={op.phase ?? 0}
          min={0}
          max={359}
          onChange={(phase) => onChange({ ...op, phase })}
        />
      </>
    )
  }
  return null
}
