import { DEMO } from '@/lib/account'
import { supabase } from '@/lib/supabase'
import type { PhotoStore } from './photos'

const files = () => {
  if (DEMO || !navigator.onLine) throw new Error('No photo storage right now')
  return supabase.storage.from('photos')
}
/** A weak signal at the gym must not keep a save waiting forever. */
const soon = <T>(work: PromiseLike<T>): Promise<T> => Promise.race([work, new Promise<never>((_, no) => { setTimeout(() => no(new Error('Too slow')), 30_000) })])
const check = <T>({ data, error }: { data: T; error: Error | null }) => { if (error) throw error; return data }

/** The private bucket, reached with the signed in user's own access. */
export const bucket: PhotoStore = {
  async add(path, photo) { check(await soon(files().upload(path, photo, { contentType: 'image/jpeg', cacheControl: '0' }))) },
  async get(path) {
    const blob = check(await soon(files().download(path)))
    if (!blob) throw new Error('No photo')
    return blob
  },
  async drop(path) { check(await soon(files().remove([path]))) },
}
