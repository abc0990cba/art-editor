/** Field groups for Grid Author inspector. */
import type { RecipeOp } from '../../engine/arrangement/index.ts'
import { TextField } from '../../shared/ui/index.tsx'
import { CurveFields } from './grid-author-curve-fields.component.tsx'
import { AuthorNum } from './grid-author-num.component.tsx'
import { OrnamentFields } from './grid-author-ornament-fields.component.tsx'
import { StampFields } from './grid-author-stamp-fields.component.tsx'

function LatticeFields({ op, onChange }: { op: RecipeOp; onChange: (next: RecipeOp) => void }) {
  if (op.op === 'orthoTracks') {
    return (
      <>
        <AuthorNum
          label="alt"
          value={op.alt ?? 0}
          min={0}
          max={1}
          onChange={(alt) => onChange({ ...op, alt })}
        />
        <AuthorNum
          label="step"
          value={op.step ?? 20}
          min={5}
          max={80}
          onChange={(step) => onChange({ ...op, step })}
        />
        <AuthorNum
          label="wide"
          value={op.wide ?? 24}
          min={4}
          max={80}
          onChange={(wide) => onChange({ ...op, wide })}
        />
        <AuthorNum
          label="gutter"
          value={op.gutter ?? 10}
          min={2}
          max={60}
          onChange={(gutter) => onChange({ ...op, gutter })}
        />
      </>
    )
  }
  if (op.op === 'cellFills') {
    return (
      <>
        <AuthorNum
          label="alt"
          value={op.alt ?? 0}
          min={0}
          max={1}
          onChange={(alt) => onChange({ ...op, alt })}
        />
        <AuthorNum
          label="step"
          value={op.step ?? 20}
          min={5}
          max={80}
          onChange={(step) => onChange({ ...op, step })}
        />
        <AuthorNum
          label="inner"
          value={op.inner ?? 0.85}
          min={0}
          max={1}
          step={0.01}
          onChange={(inner) => onChange({ ...op, inner })}
        />
        <AuthorNum
          label="corner"
          value={op.corner ?? 8}
          min={0}
          max={40}
          step={0.5}
          onChange={(corner) => onChange({ ...op, corner })}
        />
      </>
    )
  }
  if (
    op.op === 'squares' ||
    op.op === 'hexLattice' ||
    op.op === 'diamond' ||
    op.op === 'triLattice'
  ) {
    return (
      <AuthorNum
        label="step"
        value={op.step ?? 20}
        min={4}
        max={80}
        onChange={(step) => onChange({ ...op, step })}
      />
    )
  }
  if (op.op === 'parallels') {
    return (
      <>
        <AuthorNum
          label="angle"
          value={op.angle}
          min={0}
          max={179}
          onChange={(angle) => onChange({ ...op, angle })}
        />
        <AuthorNum
          label="step"
          value={op.step ?? 15}
          min={2}
          max={80}
          onChange={(step) => onChange({ ...op, step })}
        />
      </>
    )
  }
  return null
}

function ShapeFields({ op, onChange }: { op: RecipeOp; onChange: (next: RecipeOp) => void }) {
  if (op.op === 'spokes') {
    return (
      <>
        <AuthorNum
          label="count"
          value={op.count ?? 12}
          min={2}
          max={36}
          onChange={(count) => onChange({ ...op, count })}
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
  if (op.op === 'rings') {
    return (
      <>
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
          label="step"
          value={op.step ?? 15}
          min={4}
          max={80}
          onChange={(step) => onChange({ ...op, step })}
        />
        <AuthorNum
          label="count"
          value={op.count ?? 6}
          min={1}
          max={24}
          onChange={(count) => onChange({ ...op, count })}
        />
      </>
    )
  }
  if (op.op === 'seg') {
    return (
      <>
        <AuthorNum
          label="x1"
          value={op.x1}
          min={0}
          max={240}
          onChange={(x1) => onChange({ ...op, x1 })}
        />
        <AuthorNum
          label="y1"
          value={op.y1}
          min={0}
          max={240}
          onChange={(y1) => onChange({ ...op, y1 })}
        />
        <AuthorNum
          label="x2"
          value={op.x2}
          min={0}
          max={240}
          onChange={(x2) => onChange({ ...op, x2 })}
        />
        <AuthorNum
          label="y2"
          value={op.y2}
          min={0}
          max={240}
          onChange={(y2) => onChange({ ...op, y2 })}
        />
      </>
    )
  }
  if (op.op === 'circle') {
    return (
      <>
        <AuthorNum
          label="cx"
          value={op.cx}
          min={0}
          max={240}
          onChange={(cx) => onChange({ ...op, cx })}
        />
        <AuthorNum
          label="cy"
          value={op.cy}
          min={0}
          max={240}
          onChange={(cy) => onChange({ ...op, cy })}
        />
        <AuthorNum
          label="r"
          value={op.r}
          min={1}
          max={160}
          onChange={(r) => onChange({ ...op, r })}
        />
      </>
    )
  }
  if (op.op === 'poly') {
    return (
      <TextField
        value={op.points.map(([x, y]) => `${x},${y}`).join('; ')}
        ariaLabel="points"
        onChange={(raw) => {
          const points: [number, number][] = []
          for (const part of raw.split(/[;|]/)) {
            const bits = part.split(',').map((s) => Number(s.trim()))
            const x = bits[0]
            const y = bits[1]
            if (Number.isFinite(x) && Number.isFinite(y)) points.push([x!, y!])
          }
          if (points.length >= 2) onChange({ ...op, points })
        }}
      />
    )
  }
  return null
}

function ArrayFields({ op, onChange }: { op: RecipeOp; onChange: (next: RecipeOp) => void }) {
  if (op.op === 'arrayRect') {
    return (
      <>
        <AuthorNum
          label="cols"
          value={op.cols}
          min={1}
          max={16}
          onChange={(cols) => onChange({ ...op, cols })}
        />
        <AuthorNum
          label="rows"
          value={op.rows}
          min={1}
          max={16}
          onChange={(rows) => onChange({ ...op, rows })}
        />
        <AuthorNum
          label="pitchX"
          value={op.pitchX}
          min={4}
          max={120}
          onChange={(pitchX) => onChange({ ...op, pitchX })}
        />
        <AuthorNum
          label="pitchY"
          value={op.pitchY}
          min={4}
          max={120}
          onChange={(pitchY) => onChange({ ...op, pitchY })}
        />
        <AuthorNum
          label="ox"
          value={op.ox ?? 0}
          min={0}
          max={240}
          onChange={(ox) => onChange({ ...op, ox })}
        />
        <AuthorNum
          label="oy"
          value={op.oy ?? 0}
          min={0}
          max={240}
          onChange={(oy) => onChange({ ...op, oy })}
        />
        <StampFields stamp={op.stamp} onChange={(stamp) => onChange({ ...op, stamp })} />
      </>
    )
  }
  if (op.op === 'arrayRadial') {
    return (
      <>
        <AuthorNum
          label="count"
          value={op.count}
          min={1}
          max={36}
          onChange={(count) => onChange({ ...op, count })}
        />
        <AuthorNum
          label="radius"
          value={op.radius}
          min={4}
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
        <AuthorNum
          label="phase"
          value={op.phase ?? 0}
          min={0}
          max={359}
          onChange={(phase) => onChange({ ...op, phase })}
        />
        <StampFields stamp={op.stamp} onChange={(stamp) => onChange({ ...op, stamp })} />
      </>
    )
  }
  return null
}

export function OpFields({ op, onChange }: { op: RecipeOp; onChange: (next: RecipeOp) => void }) {
  return (
    <>
      <LatticeFields op={op} onChange={onChange} />
      <ShapeFields op={op} onChange={onChange} />
      <ArrayFields op={op} onChange={onChange} />
      <CurveFields op={op} onChange={onChange} />
      <OrnamentFields op={op} onChange={onChange} />
    </>
  )
}
