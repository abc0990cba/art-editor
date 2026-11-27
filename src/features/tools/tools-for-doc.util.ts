import type { Doc } from '../../engine/core/doc.ts'
import type { Tool } from '../../state/tools.slice.ts'
import { allOrder } from './tool-icons.component.tsx'

/**
 * CreateX-style arrangement paints whole faces — brush tips, shapes, pen, connectors and flood fill
 * have no meaning there. Lattice/modular keep the full rail.
 */
export const ARRANGEMENT_TOOLS: readonly Tool[] = ['select', 'hand', 'pencil', 'eraser', 'picker']

/** Tools shown in the rail / mobile strip for the current document kind. */
export function toolsForDoc(doc: Pick<Doc, 'docKind'>): readonly Tool[] {
  if (doc.docKind === 'arrangement') return ARRANGEMENT_TOOLS
  return allOrder
}

export function isToolAllowed(doc: Pick<Doc, 'docKind'>, tool: Tool): boolean {
  return toolsForDoc(doc).includes(tool)
}

/** Fallback when the active tool is not allowed on this document. */
export function fallbackTool(): Tool {
  return 'pencil'
}
