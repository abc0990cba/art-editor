import { describe, expect, it } from 'vitest'

import { isToolAllowed, toolsForDoc } from './tools-for-doc.util.ts'

describe('toolsForDoc', () => {
  it('keeps the full rail for lattice docs', () => {
    expect(toolsForDoc({ docKind: 'lattice' }).length).toBeGreaterThan(10)
  })

  it('limits arrangement to face-paint tools', () => {
    const tools = toolsForDoc({ docKind: 'arrangement' })
    expect(tools).toEqual(['select', 'hand', 'pencil', 'eraser', 'picker'])
    expect(isToolAllowed({ docKind: 'arrangement' }, 'fill')).toBe(false)
    expect(isToolAllowed({ docKind: 'arrangement' }, 'rect')).toBe(false)
    expect(isToolAllowed({ docKind: 'arrangement' }, 'pencil')).toBe(true)
  })
})
