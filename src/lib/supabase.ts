import { createClient } from '@supabase/supabase-js'
import type { Row, TableName } from '@/data/types'
import type { Remote } from './sync'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const configured = Boolean(url && key)
export const supabase = createClient(url || 'http://localhost:1', key || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  // Wifi without internet never answers. Without a limit the app would wait for it for minutes.
  global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(30_000) }) },
})

export const remote: Remote = {
  async upsert(table: TableName, rows: Row[]) {
    const { error } = await supabase.from(table).upsert(rows)
    if (error) throw new Error(`${table}: ${error.message}`)
  },
  async changedSince(table, since, offset, limit) {
    const { data, error } = await supabase.from(table).select('*').gte('updated_at', since).order('updated_at').order('id').range(offset, offset + limit - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    return data as Row[]
  },
}
