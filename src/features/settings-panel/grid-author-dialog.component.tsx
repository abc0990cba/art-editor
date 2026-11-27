/** Grid Author: build a construction-grid recipe as an editable op stack with live preview. */
import { useMemo, useState } from 'react'

import {
  arrangementOverlayPath,
  blankGridRecipe,
  buildRecipePrimitives,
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

async function persistRecipe(recipe: GridRecipe): Promise<void> {
  upsertRecipe(recipe)
  const now = Date.now()
  await saveConstructionGrid({
    id: recipe.id,
    name: recipe.name,
    createdAt: now,
    updatedAt: now,
    recipe,
  })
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
  const [recipe, setRecipe] = useState<GridRecipe>(() =>
    initial ? structuredClone(initial) : blankGridRecipe(),
  )
  const [selected, setSelected] = useState(() => (initial && initial.layers.length > 0 ? 0 : -1))
  const [busy, setBusy] = useState(false)

  const previewPath = useMemo(() => {
    if (recipe.layers.length === 0) return ''
    const prims = buildRecipePrimitives(recipe, recipeDefaults(recipe))
    return arrangementOverlayPath(prims)
  }, [recipe])

  const selectedOp =
    selected >= 0 && selected < recipe.layers.length ? recipe.layers[selected]! : null

  const setLayers = (layers: RecipeOp[], nextSelected = selected) => {
    setRecipe((r) => ({ ...r, layers }))
    setSelected(nextSelected)
  }

  const addOp = (kind: RecipeOpKind) => {
    const next = [...recipe.layers, defaultRecipeOp(kind)]
    setLayers(next, next.length - 1)
  }

  const deleteOp = () => {
    if (selected < 0) return
    const next = recipe.layers.filter((_, i) => i !== selected)
    const nextSel = next.length === 0 ? -1 : Math.min(selected, next.length - 1)
    setLayers(next, nextSel)
  }

  const moveOp = (dir: -1 | 1) => {
    const j = selected + dir
    if (selected < 0 || j < 0 || j >= recipe.layers.length) return
    const next = recipe.layers.slice()
    const tmp = next[selected]!
    next[selected] = next[j]!
    next[j] = tmp
    setLayers(next, j)
  }

  const patchSelected = (op: RecipeOp) => {
    if (selected < 0) return
    const next = recipe.layers.slice()
    next[selected] = op
    setLayers(next, selected)
  }

  const save = async () => {
    if (recipe.layers.length === 0) return
    setBusy(true)
    try {
      const name = recipe.name.trim().slice(0, 48) || 'Custom grid'
      const toSave: GridRecipe = { ...recipe, name }
      await persistRecipe(toSave)
      setArrangementGrid(toSave.id, recipeDefaults(toSave))
      onSaved(toSave)
      onClose()
    } catch {
      /* keep dialog open */
    }
    setBusy(false)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex w-full flex-col gap-3 overflow-hidden p-4 lg:max-h-[90vh] lg:max-w-4xl lg:rounded-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-body text-sm font-semibold tracking-wide">
            {t('arrangement.author.title')}
          </DialogTitle>
          <Tooltip label={t('dialog.close')}>
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              ×
            </Button>
          </Tooltip>
        </div>

        <TextField
          value={recipe.name}
          placeholder={t('arrangement.customName')}
          onChange={(name) => setRecipe((r) => ({ ...r, name }))}
        />

        <div className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[1fr_1.1fr_0.9fr]">
          <GridAuthorOps
            layers={recipe.layers}
            selected={selected}
            onSelect={setSelected}
            onAdd={addOp}
            onDelete={deleteOp}
            onMove={moveOp}
          />
          <div className="bg-chip border-line flex aspect-square max-h-[min(52vh,420px)] items-center justify-center rounded-md border p-2 lg:aspect-auto lg:h-full">
            <svg viewBox="0 0 240 240" className="text-muted h-full w-full" aria-hidden>
              <rect
                x={0}
                y={0}
                width={240}
                height={240}
                fill="none"
                stroke="currentColor"
                strokeWidth={1}
              />
              {previewPath ? (
                <path d={previewPath} fill="none" stroke="currentColor" strokeWidth={1.4} />
              ) : null}
            </svg>
          </div>
          <div className="max-h-[min(52vh,420px)] overflow-y-auto lg:max-h-none">
            <GridAuthorInspector op={selectedOp} onChange={patchSelected} />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-1">
          <Chip onClick={onClose}>{t('projects.cancel')}</Chip>
          <Chip disabled={busy || recipe.layers.length === 0} onClick={() => void save()}>
            {t('arrangement.author.save')}
          </Chip>
        </div>
      </DialogContent>
    </Dialog>
  )
}
