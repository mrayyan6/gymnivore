import type { Equipment } from '@/data/types'
import { change, db, inOneGo, userId } from '@/lib/db'

/** The private photo folder. Every call throws when it fails. A fake is used in tests. */
export interface PhotoStore {
  add(path: string, photo: Blob): Promise<void>
  get(path: string): Promise<Blob>
  drop(path: string): Promise<void>
}
interface Cached { blob: Blob; stamp: string }

const CACHE = 'equipment-photo:', TO_DELETE = 'equipment-photos-to-delete'
export const photoPath = (id: string) => `${userId()}/equipment/${id}.jpg`

const waiting = async () => ((await db().meta.get(TO_DELETE))?.value as string[] | undefined) ?? []
const setWaiting = (path: string, wait: boolean) => inOneGo(db(), [db().meta], async () => {
  const others = (await waiting()).filter((p) => p !== path)
  await db().meta.put({ key: TO_DELETE, value: wait ? [...others, path] : others })
})

/** Uploads the photo and links it to the machine. False means the machine has no new photo, and nothing else is wrong. */
export async function keepPhoto(id: string, photo: Blob, store: PhotoStore): Promise<boolean> {
  try {
    const path = photoPath(id)
    // Files cannot be overwritten, so an old one goes first.
    await store.drop(path)
    await setWaiting(path, false)
    try { await store.add(path, photo) }
    catch {
      // The upload may still arrive after a timeout, so the file is deleted later.
      await setWaiting(path, true)
      await db().meta.delete(CACHE + path)
      if ((await db().equipment.get(id))?.photo_path) await change('equipment', id, { photo_path: null })
      return false
    }
    const row = await db().equipment.get(id)
    if (!row || row.deleted) { await dropPhoto(path, store); return false }
    const { updated_at } = await change('equipment', id, { photo_path: path })
    await db().meta.put({ key: CACHE + path, value: { blob: photo, stamp: updated_at } satisfies Cached })
    return true
  } catch { return false }
}

/** Shows the copy on this device first, then a newer one when the machine changed. False means there is nothing to show. */
export async function loadPhoto({ photo_path: path, updated_at }: Pick<Equipment, 'photo_path' | 'updated_at'>, store: PhotoStore, show: (photo: Blob) => void): Promise<boolean> {
  if (!path) return false
  const cached = (await db().meta.get(CACHE + path))?.value as Cached | undefined
  if (cached) show(cached.blob)
  if (cached?.stamp === updated_at) return true
  try {
    const blob = await store.get(path)
    show(blob)
    await db().meta.put({ key: CACHE + path, value: { blob, stamp: updated_at } satisfies Cached })
    return true
  } catch { return Boolean(cached) }
}

/** Call after the machine no longer uses the photo. Without internet the file is deleted the next time the gym list opens. */
export async function dropPhoto(path: string, store: PhotoStore) {
  await setWaiting(path, true)
  await tidyPhotos(store)
}

/** Deletes files that are waiting, and copies on this device that no machine uses. */
export async function tidyPhotos(store: PhotoStore) {
  const used = new Set((await db().equipment.toArray()).flatMap((e) => (e.deleted || !e.photo_path ? [] : [e.photo_path])))
  const copies = (await db().meta.where('key').startsWith(CACHE).primaryKeys()).filter((key) => !used.has(key.slice(CACHE.length)))
  await db().meta.bulkDelete(copies)
  for (const path of await waiting()) {
    try { if (!used.has(path)) await store.drop(path); await setWaiting(path, false) } catch { return }
  }
}
