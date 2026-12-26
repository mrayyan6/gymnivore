import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { change, closeAccount, db, remove, save, useAccount } from '@/lib/db'
import { dropPhoto, keepPhoto, loadPhoto, photoPath, tidyPhotos, type PhotoStore } from './photos'

let n = 0, files: Map<string, Blob>, broken: Set<keyof PhotoStore>, gets: number
const fail = (name: keyof PhotoStore) => { if (broken.has(name)) throw new Error('no signal') }
const store: PhotoStore = {
  async add(path, photo) { fail('add'); if (files.has(path)) throw new Error('already there'); files.set(path, photo) },
  async get(path) { gets++; fail('get'); const f = files.get(path); if (!f) throw new Error('missing'); return f },
  async drop(path) { fail('drop'); files.delete(path) },
}
const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' })
const machine = async () => (await save('equipment', { type: 'leg_press', name: 'Leg press', note: '', photo_path: null, exercise_ids: [], confirmed: true }))[0].id
const row = async (id: string) => (await db().equipment.get(id))!
const seen = async (id: string) => { const list: string[] = []; const ok = await loadPhoto(await row(id), store, (b) => { list.push(String(b.size)) }); return { ok, list } }
beforeEach(() => { closeAccount(); useAccount(`gym${n++}`); files = new Map(); broken = new Set(); gets = 0 })

describe('keeping a photo', () => {
  it('uploads under the user and machine, and works offline afterwards', async () => {
    const id = await machine()
    expect(await keepPhoto(id, jpeg('one'), store)).toBe(true)
    expect([...files.keys()]).toEqual([`gym${n - 1}/equipment/${id}.jpg`])
    expect((await row(id)).photo_path).toBe(photoPath(id))
    broken = new Set(['get'])
    expect((await seen(id)).ok).toBe(true)
    expect(gets).toBe(0)
  })
  it('replaces by removing first', async () => {
    const id = await machine()
    await keepPhoto(id, jpeg('one'), store)
    expect(await keepPhoto(id, jpeg('second'), store)).toBe(true)
    expect(files.get(photoPath(id))?.size).toBe(6)
  })
  it('keeps the machine and the old photo when there is no signal', async () => {
    const id = await machine()
    broken = new Set(['add', 'drop'])
    expect(await keepPhoto(id, jpeg('one'), store)).toBe(false)
    expect(await row(id)).toMatchObject({ photo_path: null, deleted: false })
    broken.clear(); await keepPhoto(id, jpeg('one'), store)
    broken = new Set(['drop'])
    expect(await keepPhoto(id, jpeg('two'), store)).toBe(false)
    expect((await row(id)).photo_path).toBe(photoPath(id))
  })
  it('forgets the old photo when only the upload fails', async () => {
    const id = await machine()
    await keepPhoto(id, jpeg('one'), store)
    broken = new Set(['add'])
    expect(await keepPhoto(id, jpeg('two'), store)).toBe(false)
    expect((await row(id)).photo_path).toBeNull()
    expect(await seen(id)).toEqual({ ok: false, list: [] })
  })
  it('does not leave a file behind when the machine was removed meanwhile', async () => {
    const id = await machine()
    await remove('equipment', id)
    expect(await keepPhoto(id, jpeg('one'), store)).toBe(false)
    expect(files.size).toBe(0)
  })
})

it('shows the old copy, then fetches again when the machine changed elsewhere', async () => {
  const id = await machine()
  await keepPhoto(id, jpeg('one'), store)
  files.set(photoPath(id), jpeg('longer'))
  await db().equipment.update(id, { updated_at: 'newer' })
  expect((await seen(id)).list).toHaveLength(2)
  expect(gets).toBe(1)
  await seen(id)
  expect(gets).toBe(1)
})

describe('deleting a photo', () => {
  it('deletes the file and the copy on this device', async () => {
    const id = await machine()
    await keepPhoto(id, jpeg('one'), store)
    await remove('equipment', id); await dropPhoto(photoPath(id), store)
    expect(files.size).toBe(0)
    expect((await db().meta.toArray()).filter((m) => m.key.startsWith('equipment-photo:'))).toEqual([])
  })
  it('waits for internet, then deletes', async () => {
    const id = await machine()
    await keepPhoto(id, jpeg('one'), store)
    broken = new Set(['drop'])
    await change('equipment', id, { photo_path: null }); await dropPhoto(photoPath(id), store)
    expect(files.size).toBe(1)
    broken.clear(); await tidyPhotos(store)
    expect(files.size).toBe(0)
  })
  it('never deletes a photo a machine still uses', async () => {
    const id = await machine()
    await keepPhoto(id, jpeg('one'), store)
    await dropPhoto(photoPath(id), store)
    expect(files.size).toBe(1)
    expect((await seen(id)).ok).toBe(true)
  })
})
