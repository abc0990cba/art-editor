/** Inspector fields for rose, star, and arcs. */
import type { RecipeOp } from '../../engine/arrangement/index.ts'
import { AuthorNum } from './grid-author-num.component.tsx'

export function OrnamentFields({
  op,
  onChange,
}: {
  op: RecipeOp
  onChange: (next: RecipeOp) => void
}) {
  if (op.op === 'rose') {
    return (
      <>
        <AuthorNum
          label="petals"
          value={op.petals}
          min={2}
          max={16}
          onChange={(petals) => onChange({ ...op, petals })}
        />
        <AuthorNum
          label="radius"
          value={op.radius}
          min={8}
          max={160}
          onChange={(radius) => onChange({ ...op, radius })}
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
      </>
    )
  }
  if (op.op === 'star') {
    return (
      <>
        <AuthorNum
          label="points"
          value={op.points}
          min={3}
          max={16}
          onChange={(points) => onChange({ ...op, points })}
        />
        <AuthorNum
          label="rOuter"
          value={op.rOuter}
          min={8}
          max={160}
          onChange={(rOuter) => onChange({ ...op, rOuter })}
        />
        <AuthorNum
          label="rInner"
          value={op.rInner}
          min={2}
          max={120}
          onChange={(rInner) => onChange({ ...op, rInner })}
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
      </>
    )
  }
  if (op.op === 'arcs') {
    return (
      <>
        <AuthorNum
          label="count"
          value={op.count}
          min={1}
          max={16}
          onChange={(count) => onChange({ ...op, count })}
        />
        <AuthorNum
          label="step"
          value={op.step}
          min={4}
          max={60}
          onChange={(step) => onChange({ ...op, step })}
        />
        <AuthorNum
          label="sweep"
          value={op.sweep}
          min={10}
          max={360}
          onChange={(sweep) => onChange({ ...op, sweep })}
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
          min={-180}
          max={180}
          onChange={(phase) => onChange({ ...op, phase })}
        />
      </>
    )
  }
  return null
}
