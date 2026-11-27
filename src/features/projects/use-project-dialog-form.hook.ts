import { useState } from 'react'

import { DEFAULT_ARRANGEMENT_GRID } from '../../engine/arrangement/index.ts'
import { isArrangementDoc, isModularDoc, type Doc } from '../../engine/core/doc.ts'
import { type GridType } from '../../engine/grids/index.ts'
import { type ModularSquareSpec } from '../../engine/modular/index.ts'
import { useStore } from '../../state/editor.store.ts'
import { DEFAULT_MODULAR_DIALOG } from './modular-setup-fields.component.tsx'

type CanvasKind = 'lattice' | 'modular' | 'arrangement'

function canvasKindOf(doc: Doc, editing: boolean): CanvasKind {
  if (!editing) return 'lattice'
  if (isArrangementDoc(doc)) return 'arrangement'
  if (isModularDoc(doc)) return 'modular'
  return 'lattice'
}

function initialForm(mode: 'create' | 'edit', doc: Doc, projectName: string) {
  const editing = mode === 'edit'
  const mod = editing ? doc.modular : undefined
  const d = DEFAULT_MODULAR_DIALOG
  return {
    name: editing ? projectName : '',
    kind: canvasKindOf(doc, editing),
    cols: editing ? doc.cols : 128,
    rows: editing ? doc.rows : 128,
    gridType: (editing ? doc.gridType : 'square') as GridType,
    even: editing ? doc.radialEven : false,
    rotation: editing ? (doc.gridRotation ?? 0) : 0,
    slotCols: mod?.slotCols ?? d.slotCols,
    slotRows: mod?.slotRows ?? d.slotRows,
    wide: mod?.colPattern.wide ?? d.wide,
    gutter: mod?.colPattern.gutter ?? d.gutter,
    syncAxes: mod?.syncAxes ?? d.syncAxes,
    cornerRadius: mod?.module.cornerRadius ?? d.cornerRadius,
    inset: mod?.module.inset ?? d.inset,
  }
}

/** Form state + apply for the pixel project create/edit dialog. */
export function useProjectDialogForm(opts: {
  mode: 'create' | 'edit'
  scope: 'full' | 'name'
  onClose: () => void
  onCreated?: () => void
  doc: Doc
  projectName: string
}) {
  const { mode, scope, onClose, onCreated, doc, projectName } = opts
  const newDoc = useStore((s) => s.newDoc)
  const newModularDoc = useStore((s) => s.newModularDoc)
  const newArrangementDoc = useStore((s) => s.newArrangementDoc)
  const setSize = useStore((s) => s.setSize)
  const setGridType = useStore((s) => s.setGridType)
  const setGridRotation = useStore((s) => s.setGridRotation)
  const setRadialEven = useStore((s) => s.setRadialEven)
  const setModularSpec = useStore((s) => s.setModularSpec)
  const setProjectName = useStore((s) => s.setProjectName)
  const requestFit = useStore((s) => s.requestFit)

  const init = initialForm(mode, doc, projectName)
  const [name, setName] = useState(init.name)
  const [kind, setKind] = useState<CanvasKind>(init.kind)
  const [cols, setCols] = useState(init.cols)
  const [rows, setRows] = useState(init.rows)
  const [gridType, setGridTypeLocal] = useState<GridType>(init.gridType)
  const [even, setEven] = useState(init.even)
  const [rotation, setRotation] = useState(init.rotation)
  const [slotCols, setSlotCols] = useState(init.slotCols)
  const [slotRows, setSlotRows] = useState(init.slotRows)
  const [wide, setWide] = useState(init.wide)
  const [gutter, setGutter] = useState(init.gutter)
  const [syncAxes, setSyncAxes] = useState(init.syncAxes)
  const [cornerRadius, setCornerRadius] = useState(init.cornerRadius)
  const [inset, setInset] = useState(init.inset)

  const finish = () => {
    if (mode === 'create' && onCreated) onCreated()
    else onClose()
  }

  const apply = () => {
    if (scope === 'name') {
      setProjectName(name.trim())
      finish()
      return
    }
    if (kind === 'modular') {
      const spec: ModularSquareSpec = {
        family: 'modularSquare',
        slotCols,
        slotRows,
        colPattern: { wide, gutter },
        rowPattern: { wide, gutter },
        syncAxes,
        module: { cornerRadius, inset },
      }
      if (mode === 'create' || !isModularDoc(doc)) newModularDoc()
      setModularSpec(spec)
    } else if (kind === 'arrangement') {
      if (mode === 'create' || !isArrangementDoc(doc)) {
        newArrangementDoc(DEFAULT_ARRANGEMENT_GRID)
      }
    } else {
      if (mode === 'create' || isModularDoc(doc) || isArrangementDoc(doc)) newDoc()
      setGridType(gridType)
      if (gridType === 'radial') setRadialEven(even)
      setSize(Math.max(1, cols), Math.max(1, rows))
      setGridRotation(rotation)
    }
    setProjectName(name.trim())
    requestFit()
    finish()
  }

  return {
    name,
    setName,
    kind,
    setKind,
    cols,
    rows,
    gridType,
    even,
    rotation,
    setCols,
    setRows,
    setGridTypeLocal,
    setEven,
    setRotation,
    slotCols,
    slotRows,
    wide,
    gutter,
    syncAxes,
    cornerRadius,
    inset,
    setSlotCols,
    setSlotRows,
    setWide,
    setGutter,
    setSyncAxes,
    setCornerRadius,
    setInset,
    apply,
  }
}
