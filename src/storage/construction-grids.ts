/**
 * User construction-grid library (recipe JSON) in IndexedDB — shared across projects on this
 * device. Bundled packs live in engine/arrangement/packs; docs also embed recipe snapshots.
 */
import { parseGridRecipe, type GridRecipe } from '../engine/arrangement/recipe.ts'
import { openDb, reqToPromise } from './db.ts'

export interface ConstructionGridEntry {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  recipe: GridRecipe
}

const STORE = 'constructionGrids'
const memory = new Map<string, ConstructionGridEntry>()

export function sortConstructionGrids(entries: ConstructionGridEntry[]): ConstructionGridEntry[] {
  return [...entries].sort((a, b) => b.updatedAt - a.updatedAt)
}

function withValidRecipe(entry: ConstructionGridEntry): ConstructionGridEntry | null {
  const recipe = parseGridRecipe(entry.recipe)
  if (!recipe) return null
  return { ...entry, id: recipe.id, name: recipe.name, recipe }
}

export async function listConstructionGrids(): Promise<ConstructionGridEntry[]> {
  const db = await openDb()
  if (!db) {
    return sortConstructionGrids(
      [...memory.values()]
        .map(withValidRecipe)
        .filter((e): e is ConstructionGridEntry => e != null),
    )
  }
  const store = db.transaction(STORE, 'readonly').objectStore(STORE)
  const entries = await reqToPromise<ConstructionGridEntry[]>(store.getAll())
  return sortConstructionGrids(
    entries.map(withValidRecipe).filter((e): e is ConstructionGridEntry => e != null),
  )
}

export async function saveConstructionGrid(entry: ConstructionGridEntry): Promise<void> {
  const clean = withValidRecipe(entry)
  if (!clean) return
  const db = await openDb()
  if (!db) {
    memory.set(clean.id, clean)
    return
  }
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
  await reqToPromise(store.put(clean))
}

export async function deleteConstructionGrid(id: string): Promise<void> {
  const db = await openDb()
  if (!db) {
    memory.delete(id)
    return
  }
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
  await reqToPromise(store.delete(id))
}
