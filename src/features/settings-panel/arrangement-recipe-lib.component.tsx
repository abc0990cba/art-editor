/** Custom construction-grid library: author blank, edit, clone templates, import/export packs. */
import { useEffect, useState } from 'react'

import {
  blankGridRecipe,
  cloneRecipeTemplate,
  getRecipe,
  listExtraGrids,
  listLibraryGrids,
  parseGridRecipePack,
  recipeDefaults,
  recipeTemplates,
  removeRecipe,
  serializeRecipePack,
  upsertRecipe,
  type GridRecipe,
} from '../../engine/arrangement/index.ts'
import { useI18n } from '../../shared/i18n/i18n.provider.tsx'
import { download } from '../../shared/lib/file-download.util.ts'
import { Chip, TextField } from '../../shared/ui/index.tsx'
import { ensureConstructionGridLibrary } from '../../state/construction-grid-library.util.ts'
import { useStore } from '../../state/editor.store.ts'
import { deleteConstructionGrid, saveConstructionGrid } from '../../storage/construction-grids.ts'
import {
  ArrangementRecipeThumbs,
  type RecipeAuthorDraft,
} from './arrangement-recipe-thumbs.component.tsx'
import { GridAuthorDialog } from './grid-author-dialog.component.tsx'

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

/** Custom / pack grids + create / import / export controls. */
export function ArrangementRecipeLib({
  currentId,
  onSelect,
  thumb,
}: {
  currentId: string
  onSelect: (gridId: string) => void
  thumb: (gridId: string) => string
}) {
  const { t } = useI18n()
  const [, bump] = useState(0)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [author, setAuthor] = useState<RecipeAuthorDraft | null>(null)
  const setArrangementGrid = useStore((s) => s.setArrangementGrid)

  useEffect(() => {
    void ensureConstructionGridLibrary().then(() => bump((n) => n + 1))
  }, [])

  const customs = listExtraGrids()
  const templates = recipeTemplates()
  const refresh = () => bump((n) => n + 1)

  const createFrom = async (template: GridRecipe) => {
    setBusy(true)
    try {
      const recipe = cloneRecipeTemplate(template, name || template.name)
      await persistRecipe(recipe)
      setArrangementGrid(recipe.id, recipeDefaults(recipe))
      setName('')
      refresh()
    } catch {
      /* keep UI usable */
    }
    setBusy(false)
  }

  const remove = async (id: string) => {
    setBusy(true)
    try {
      removeRecipe(id)
      await deleteConstructionGrid(id)
      if (currentId === id) {
        const fallback = listLibraryGrids()[0]
        if (fallback) onSelect(fallback.id)
      }
      refresh()
    } catch {
      /* keep UI usable */
    }
    setBusy(false)
  }

  const exportPack = () => {
    const grids = listExtraGrids()
      .map((g) => getRecipe(g.id))
      .filter((r): r is GridRecipe => r != null)
    if (grids.length === 0) return
    download(
      new Blob(
        [
          serializeRecipePack({
            version: 1,
            name: 'Ditherlab construction grids',
            grids,
          }),
        ],
        { type: 'application/json' },
      ),
      'construction-grids.json',
    )
  }

  const importPack = async (file: File) => {
    setBusy(true)
    try {
      const pack = parseGridRecipePack(JSON.parse(await file.text()) as unknown)
      if (pack) {
        for (const recipe of pack.grids) await persistRecipe(recipe)
        refresh()
      }
    } catch {
      /* keep UI usable */
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-muted text-[10px]">{t('arrangement.custom')}</p>
      <ArrangementRecipeThumbs
        customs={customs}
        currentId={currentId}
        busy={busy}
        thumb={thumb}
        onSelect={onSelect}
        onEdit={(id) => {
          const recipe = getRecipe(id)
          if (recipe) setAuthor(structuredClone(recipe))
        }}
        onRemove={(id) => void remove(id)}
      />
      <TextField value={name} placeholder={t('arrangement.customName')} onChange={setName} />
      <div className="flex flex-wrap gap-1">
        <Chip
          disabled={busy}
          onClick={() => setAuthor(name.trim() ? blankGridRecipe(name.trim()) : 'blank')}
        >
          {t('arrangement.author.new')}
        </Chip>
        {templates.map((tpl) => (
          <Chip key={tpl.id} disabled={busy} onClick={() => void createFrom(tpl)}>
            {t('arrangement.cloneTemplate')}: {tpl.name}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <Chip disabled={busy || customs.length === 0} onClick={exportPack}>
          {t('arrangement.exportPack')}
        </Chip>
        <label className="border-line bg-chip text-body hover:border-chip-line inline-flex cursor-pointer items-center rounded-md border px-2 py-1 text-[10px]">
          {t('arrangement.importPack')}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void importPack(f)
            }}
          />
        </label>
      </div>
      {author !== null && (
        <GridAuthorDialog
          initial={author === 'blank' ? null : author}
          onClose={() => setAuthor(null)}
          onSaved={(recipe) => {
            setAuthor(null)
            setName('')
            onSelect(recipe.id)
            refresh()
          }}
        />
      )}
    </div>
  )
}
