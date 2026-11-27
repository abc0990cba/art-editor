/** Grid Author: build a construction-grid recipe as an editable op stack with live preview. */
import { useMemo, useState } from 'react'

import {
  applyRecipeOpXform,
  arrangementOverlayPath,
  blankGridRecipe,
  buildOpPrimitives,
  defaultRecipeOp,
  recipeDefaults,
  upsertRecipe,
  type GridRecipe,
  type RecipeOp,
  type RecipeOpKind,
} from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { Chip, TextField } from '../../shared/ui/index.tsx'
import { Button } from '../../shared/ui/shadcn/button.tsx'
import { Dialog, DialogContent, DialogTitle } from '../../shared/ui/shadcn/dialog.tsx'
import { Tooltip } from '../../shared/ui/tooltip.component.tsx'
import { useStore } from '../../state/editor.store.ts'
import { saveConstructionGrid } from '../../storage/construction-grids.ts'
import { GridAuthorInspector } from './grid-author-inspector.component.tsx'
import { GridAuthorOps } from './grid-author-ops.component.tsx'
import { GridAuthorPreview } from './grid-author-preview.component.tsx'

/** Register immediately; IndexedDB persistence is best-effort and must not block the UI. */
function persistRecipe(recipe: GridRecipe): void {
  upsertRecipe(recipe)
  const now = Date.now()
  void saveConstructionGrid({
    id: recipe.id,
    name: recipe.name,
    createdAt: now,
    updatedAt: now,
    recipe,
  }).catch(() => {
    /* registry already has the grid; library reload can retry later */
  })
}

function useAuthorStack(initial: GridRecipe | null | undefined) {
  const [recipe, setRecipe] = useState<GridRecipe>(() =>
    initial ? structuredClone(initial) : blankGridRecipe(),
  )
  const [selected, setSelected] = useState(() => (initial && initial.layers.length > 0 ? 0 : -1))

  const setLayers = (layers: RecipeOp[], nextSelected = selected) => {
    setRecipe((r) => ({ ...r, layers }))
    setSelected(nextSelected)
  }

  const addOp = (kind: RecipeOpKind) => {
    const next = [...recipe.layers, defaultRecipeOp(kind)]
    setLayers(next, next.length - 1)
  }

  const deleteAt = (index: number) => {
    const next = recipe.layers.filter((_, i) => i !== index)
    let nextSel = selected
    if (selected === index) nextSel = next.length === 0 ? -1 : Math.min(index, next.length - 1)
    else if (selected > index) nextSel = selected - 1
    setLayers(next, nextSel)
  }

  const reorder = (from: number, to: number) => {
    if (from === to) return
    const next = recipe.layers.slice()
    const [item] = next.splice(from, 1)
    if (!item) return
    next.splice(to, 0, item)
    let nextSel = selected
    if (selected === from) nextSel = to
    else if (from < selected && to >= selected) nextSel = selected - 1
    else if (from > selected && to <= selected) nextSel = selected + 1
    setLayers(next, nextSel)
  }

  const setOpacity = (index: number, opacity: number) => {
    const next = recipe.layers.slice()
    const cur = next[index]
    if (!cur) return
    next[index] = { ...cur, opacity }
    setLayers(next, selected)
  }

  const patchSelected = (op: RecipeOp) => {
    if (selected < 0) return
    const next = recipe.layers.slice()
    next[selected] = op
    setLayers(next, selected)
  }

  return {
    recipe,
    setRecipe,
    selected,
    setSelected,
    addOp,
    deleteAt,
    reorder,
    setOpacity,
    patchSelected,
  }
}

export function GridAuthorDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial?: GridRecipe | null
  onClose: () => void
  onSaved: (recipe: GridRecipe) => void
}) {
  const { t } = useI18n()
  const setArrangementGrid = useStore((s) => s.setArrangementGrid)
  const requestFit = useStore((s) => s.requestFit)
  const stack = useAuthorStack(initial)
  const [open, setOpen] = useState(true)
  const [busy, setBusy] = useState(false)

  const previewLayers = useMemo(() => {
    const p = recipeDefaults(stack.recipe)
    return stack.recipe.layers.map((layer) => {
      if ((layer.opacity ?? 1) < 0.02) return { d: '', opacity: 0 }
      const prims = applyRecipeOpXform(buildOpPrimitives(layer, p), layer)
      return { d: arrangementOverlayPath(prims), opacity: layer.opacity ?? 1 }
    })
  }, [stack.recipe])

  const selectedOp =
    stack.selected >= 0 && stack.selected < stack.recipe.layers.length
      ? stack.recipe.layers[stack.selected]!
      : null

  const dismiss = () => {
    setOpen(false)
    onClose()
  }

  const save = () => {
    if (stack.recipe.layers.length === 0 || busy) return
    setBusy(true)
    const name = stack.recipe.name.trim().slice(0, 48) || 'Custom grid'
    const toSave: GridRecipe = { ...stack.recipe, name }
    try {
      persistRecipe(toSave)
      setArrangementGrid(toSave.id, recipeDefaults(toSave))
      requestFit()
      setOpen(false)
      onSaved(toSave)
      onClose()
    } catch {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh w-full flex-col gap-3 overflow-hidden p-3 lg:h-[min(92vh,920px)] lg:w-[calc(100vw-1.5rem)] lg:max-w-none lg:rounded-xl lg:p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-body text-sm font-semibold tracking-wide">
            {t('arrangement.author.title')}
          </DialogTitle>
          <Tooltip label={t('dialog.close')}>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={dismiss}>
              ×
            </Button>
          </Tooltip>
        </div>
        <TextField
          value={stack.recipe.name}
          placeholder={t('arrangement.customName')}
          onChange={(name) => stack.setRecipe((r) => ({ ...r, name }))}
        />
        <div className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[minmax(240px,0.9fr)_minmax(0,1.4fr)_minmax(220px,0.85fr)]">
          <GridAuthorOps
            layers={stack.recipe.layers}
            selected={stack.selected}
            onSelect={stack.setSelected}
            onAdd={stack.addOp}
            onDeleteAt={stack.deleteAt}
            onReorder={stack.reorder}
            onOpacity={stack.setOpacity}
          />
          <GridAuthorPreview layers={previewLayers} />
          <div className="min-h-0 overflow-y-auto">
            <GridAuthorInspector op={selectedOp} onChange={stack.patchSelected} />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          <Chip disabled={busy} onClick={dismiss}>
            {t('projects.cancel')}
          </Chip>
          <Chip disabled={busy || stack.recipe.layers.length === 0} onClick={save}>
            {t('arrangement.author.save')}
          </Chip>
        </div>
      </DialogContent>
    </Dialog>
  )
}
