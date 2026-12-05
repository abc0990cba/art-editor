import { Tooltip as TooltipPrimitive } from 'radix-ui'
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'

import { TooltipContent } from './shadcn/tooltip.tsx'

const SHOW_DELAY_MS = 350

/**
 * Hover pointers only: a tap focuses the trigger and pops the bubble instantly over the UI (there
 * is no hover to wait for), so touch devices get the accessible name without the bubble.
 */
const HAS_HOVER =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(hover: hover)').matches
    : true

type TooltipSide = 'top' | 'right' | 'bottom' | 'left'

/**
 * Hover/focus tooltip on the shadcn/Radix primitive. Wraps a single trigger element (the bubble
 * portals to the body, flips by available space and never clips); passing no label renders the
 * trigger untouched. A string label doubles as the trigger's accessible name when it has none.
 *
 * Default side is `left` so right-column settings tips don't cover the controls underneath.
 */
export function Tooltip({
  label,
  side = 'left',
  children,
}: {
  label?: ReactNode
  side?: TooltipSide
  children: ReactElement
}) {
  if (!label || !isValidElement(children)) return children
  const props = children.props as { 'aria-label'?: unknown }
  const trigger =
    typeof label === 'string' && props['aria-label'] === undefined
      ? cloneElement(children as ReactElement<{ 'aria-label'?: string }>, {
          'aria-label': label,
        })
      : children
  if (!HAS_HOVER) return trigger
  return (
    <TooltipPrimitive.Root delayDuration={SHOW_DELAY_MS}>
      <TooltipPrimitive.Trigger asChild>{trigger}</TooltipPrimitive.Trigger>
      <TooltipContent
        side={side}
        sideOffset={8}
        collisionPadding={12}
        className="text-label max-w-56 text-left"
      >
        {label}
      </TooltipContent>
    </TooltipPrimitive.Root>
  )
}
