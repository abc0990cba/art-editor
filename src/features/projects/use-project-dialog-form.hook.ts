import { useState } from 'react'

import {
  boardSizeOf,
  DEFAULT_ARRANGEMENT_GRID,
  DEFAULT_BOARD_SIZE,
} from '../../engine/arrangement/index.ts'
import { isArrangementDoc, type Doc } from '../../engine/core/doc.ts'
import { type GridType } from '../../engine/grids/index.ts'
import { useStore } from '../../state/editor.store.ts'

type CanvasKind = 'lattice' | 'arrangement'

function canvasKindOf(doc: Doc, editing: boolean): CanvasKind {
  if (!editing) return 'lattice'
  if (isArrangementDoc(doc)) return 'arrangement'
  return 'lattice'
}

function initialForm(mode: 'create' | 'edit', doc: Doc, projectName: string) {
  const editing = mode === 'edit'
  const arrangement = isArrangementDoc(doc) && doc.arrangement ? doc.arrangement : null
  return {
    name: editing ? projectName : '',
    kind: canvasKindOf(doc, editing),
    cols: editing ? doc.cols : 128,
    rows: editing ? doc.rows : 128,
    gridType: (editing ? doc.gridType : 'square') as GridType,
    even: editing ? doc.radialEven : false,
    rotation: editing ? (doc.gridRotation ?? 0) : 0,
    boardSize: editing && arrangement ? boardSizeOf(arrangement) : DEFAULT_BOARD_SIZE,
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
  const newArrangementDoc = useStore((s) => s.newArrangementDoc)
  const setSize = useStore((s) => s.setSize)
  const setArrangementBoardSize = useStore((s) => s.setArrangementBoardSize)
  const setGridType = useStore((s) => s.setGridType)
  const setGridRotation = useStore((s) => s.setGridRotation)
  const setRadialEven = useStore((s) => s.setRadialEven)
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
  const [boardSize, setBoardSize] = useState(init.boardSize)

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
    if (kind === 'arrangement') {
      if (mode === 'create' || !isArrangementDoc(doc)) {
        newArrangementDoc(DEFAULT_ARRANGEMENT_GRID, boardSize)
      } else {
        setArrangementBoardSize(boardSize)
      }
    } else {
      if (mode === 'create' || isArrangementDoc(doc)) newDoc()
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
    boardSize,
    setCols,
    setRows,
    setGridTypeLocal,
    setEven,
    setRotation,
    setBoardSize,
    apply,
  }
}
