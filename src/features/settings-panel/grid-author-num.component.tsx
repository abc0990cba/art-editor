/** Compact numeric slider used by Grid Author inspectors. */
import { Slider } from '../../shared/ui/index.tsx'

export function AuthorNum({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
}) {
  return (
    <Slider
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      editable
      int={step >= 1}
      onChange={onChange}
    />
  )
}
