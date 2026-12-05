import type { ReactElement, ReactNode } from 'react'

/** Labeled cluster so placement / lattice / mark shape don't blur together. */
export function HalftoneChipGroup({
  label,
  layout = 'chips',
  children,
}: {
  label: string
  /** `chips` wraps horizontally; `stack` stacks sliders vertically. */
  layout?: 'chips' | 'stack'
  children: ReactNode
}): ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-muted text-[10px] font-semibold tracking-wider uppercase">{label}</span>
      <div className={layout === 'stack' ? 'flex flex-col gap-2.5' : 'flex flex-wrap gap-1'}>
        {children}
      </div>
    </div>
  )
}
