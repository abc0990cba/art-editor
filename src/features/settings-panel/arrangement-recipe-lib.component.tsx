/** Custom construction-grid library: clone templates, import/export JSON packs, save to IndexedDB. */
import { useEffect, useState } from 'react'

import {
  cloneRecipeTemplate,
  getRecipe,
  isRecipeGridId,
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
    } finally {
      setBusy(false)
    }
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
    } finally {
      setBusy(false)
    }
  }

  const exportPack = () => {
    const grids = listExtraGrids()
      .map((g) => getRecipe(g.id))
      .filter((r): r is GridRecipe => r != null)
    if (grids.length === 0) return
    const body = serializeRecipePack({
      version: 1,
      name: 'Ditherlab construction grids',
      grids,
    })
    download(new Blob([body], { type: 'application/json' }), 'construction-grids.json')
  }

  const importPack = async (file: File) => {
    setBusy(true)
    try {
      const text = await file.text()
      const pack = parseGridRecipePack(JSON.parse(text) as unknown)
      if (!pack) return
      for (const recipe of pack.grids) await persistRecipe(recipe)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-muted text-[10px]">{t('arrangement.custom')}</p>
      {customs.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {customs.map((g) => (
            <div key={g.id} className="bg-chip relative flex flex-col gap-1 rounded-md p-1.5">
              <button
                type="button"
                title={g.hint}
                aria-pressed={g.id === currentId}
                onClick={() => onSelect(g.id)}
                className={`flex flex-col gap-1 text-left ${
                  g.id === currentId ? 'ring-fg ring-1' : ''
                }`}
              >
                <svg viewBox="0 0 240 240" className="text-muted aspect-square w-full" aria-hidden>
                  <path d={thumb(g.id)} fill="none" stroke="currentColor" strokeWidth={1.6} />
                </svg>
                <span className="text-body truncate text-[9px] leading-tight">{g.name}</span>
              </button>
              {isRecipeGridId(g.id) && (
                <button
                  type="button"
                  className="text-muted hover:text-body absolute top-0.5 right-0.5 text-[9px]"
                  title={t('arrangement.deleteUser')}
                  disabled={busy}
                  onClick={() => void remove(g.id)}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <TextField value={name} placeholder={t('arrangement.customName')} onChange={setName} />
      <div className="flex flex-wrap gap-1">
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
    </div>
  )
}
