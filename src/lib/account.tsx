import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { closeAccount, db, inOneGo, save, stableId, setWriteListener, useAccount as openAccount, userId as userIdNow } from './db'
import { configured, remote, supabase } from './supabase'
import { syncOnce } from './sync'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import { EQUIPMENT_TYPES } from '@/data/exercises'
import type { UserSettings } from '@/data/types'

/** Only true in `npm run build:demo`. A normal build leaves out the demo and everything it needs. */
export const DEMO_SITE = import.meta.env.MODE === 'demo'
/** Keeps everything on this device, with no login: always on the demo site, and in `npm run dev` with ?demo. */
export const DEMO = DEMO_SITE || (import.meta.env.DEV && (new URLSearchParams(location.search).has('demo') || sessionStorage.getItem('demo') === '1'))
if (DEMO && !DEMO_SITE) sessionStorage.setItem('demo', '1')
const LAST = 'gymnivore-last-account'
/** True while Supabase keeps a login on this device. Signing out removes it. */
const hasLogin = () => Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))

export type Stage = 'loading' | 'signin' | 'enrol' | 'code' | 'ready'
export type SyncState = 'synced' | 'syncing' | 'waiting' | 'offline' | 'error'
interface Account { stage: Stage; userId: string | null; sync: SyncState; syncError: string; syncNow: () => Promise<void>; refresh: () => Promise<void>; signOut: (everywhere?: boolean) => Promise<boolean> }
const Ctx = createContext<Account | null>(null)
export const useAccount = () => { const c = useContext(Ctx); if (!c) throw new Error('No account'); return c }

export const DEFAULT_SETTINGS: Omit<UserSettings, 'id' | 'user_id' | 'updated_at' | 'deleted'> = {
  display_name: '', height_cm: null, birth_year: null, sex: null, goal_mode: 'gain', kcal_target: null, kcal_target_set_on: null, protein_target_g: null, priority_muscles: [],
  training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null, start_weights: {}, weight_steps: {}, videos: {}, theme: 'system',
}
/** The same rule as strong_login() in the database: a 6 digit code or a passkey. */
export const isStrong = (level: string | null | undefined, methods: readonly (string | { method: string })[] = []) =>
  level === 'aal2' || methods.some((m) => (typeof m === 'string' ? m : m.method) === 'passkey')

/** Fills a new account with the example plan and the equipment of a normal gym. Runs only after the server copy was checked. */
export async function seed(userId: string) {
  const d = db()
  if (await d.user_settings.count()) return
  // Fixed ids: two calls at once, or two new devices, write the same rows and never a second copy.
  const plan = await Promise.all(BASE_PLAN.map(async (p, i) => ({ ...p, id: await stableId(`${userId}:plan:${i}`), position: i % 100 })))
  const gym = await Promise.all(STARTING_EQUIPMENT.map(async (type) => ({ type, id: await stableId(`${userId}:equipment:${type}`), name: EQUIPMENT_TYPES[type], note: '', photo_path: null, exercise_ids: [], confirmed: true })))
  await inOneGo(d, [d.user_settings, d.plan_items, d.equipment, d.pending], async () => {
    if (await d.user_settings.count()) return
    await save('user_settings', { ...DEFAULT_SETTINGS, id: userId })
    await save('plan_items', plan)
    await save('equipment', gym)
  })
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('loading')
  const [userId, setUserId] = useState<string | null>(null)
  const [sync, setSync] = useState<SyncState>('synced')
  const [syncError, setSyncError] = useState('')
  const ready = useRef(false)

  const syncNow = useCallback(async () => {
    if (!ready.current || DEMO) return
    if (!navigator.onLine) return setSync('offline')
    setSync('syncing')
    try { await syncOnce(db(), remote); await seed(userIdNow()); setSync((await db().pending.count()) ? 'waiting' : 'synced'); setSyncError('') }
    catch (e) { setSync(navigator.onLine ? 'error' : 'offline'); setSyncError(e instanceof Error ? e.message : String(e)) }
  }, [])

  const enter = useCallback(async (id: string, online: boolean) => {
    openAccount(id); ready.current = true
    // The first time on a device there is nothing to show yet, so wait for the server.
    const first = !(await db().user_settings.count())
    if (first && online) await syncNow()
    localStorage.setItem(LAST, id); setUserId(id)
    if (!online) setSync('offline'); else if (!first) setSync('syncing')
    setStage('ready')
    navigator.storage?.persist?.().catch(() => {})
    if (online && !first) await syncNow()
  }, [syncNow])

  /** Opens the last account from this device, without the server. Only when it was used here before. */
  const openLocal = useCallback(async (id: string) => {
    openAccount(id)
    if (!(await db().user_settings.count())) return
    setSync('syncing'); setUserId(id); setStage('ready')
  }, [])

  const refresh = useCallback(async () => {
    if (DEMO) { openAccount('demo'); await (await import('@/demo/fill')).fillDemo(); ready.current = true; setUserId('demo'); return setStage('ready') }
    if (!configured) return setStage('signin')
    const last = localStorage.getItem(LAST)
    // No signal: keep working from this device. The server still refuses everything until the login is renewed.
    if (!navigator.onLine && last) return enter(last, false)
    // Show what is on this device at once. The login and the server are checked behind it.
    if (last && !ready.current && hasLogin()) await openLocal(last)
    const { data, error } = await supabase.auth.getSession()
    // Wifi without internet, as in many gyms: the login could not be renewed, which does not mean it is gone.
    if (!data.session && last && error && isAuthRetryableFetchError(error)) return enter(last, false)
    if (!data.session) { ready.current = false; return setStage('signin') }
    const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (isStrong(level?.currentLevel, level?.currentAuthenticationMethods)) return enter(data.session.user.id, true)
    setStage(level?.nextLevel === 'aal2' ? 'code' : 'enrol')
  }, [enter, openLocal])

  const signOut = useCallback(async (everywhere = false) => {
    const failed = await supabase.auth.signOut({ scope: everywhere ? 'global' : 'local' }).then(({ error }) => Boolean(error), () => true)
    // Other devices would stay signed in, so say so and keep this one as it is.
    if (everywhere && failed) return false
    ready.current = false
    const id = localStorage.getItem(LAST)
    if (id) { const d = db(); closeAccount(); await d.delete().catch(() => {}) }
    localStorage.removeItem(LAST); setUserId(null); setStage('signin')
    return true
  }, [])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    let timer = 0
    setWriteListener(() => { if (DEMO) return; setSync(navigator.onLine ? 'waiting' : 'offline'); clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 800) })
    const wake = () => { if (document.visibilityState === 'visible') void syncNow() }
    const online = () => void refresh()
    window.addEventListener('online', online); document.addEventListener('visibilitychange', wake)
    return () => { clearTimeout(timer); window.removeEventListener('online', online); document.removeEventListener('visibilitychange', wake) }
  }, [syncNow, refresh])

  const value = useMemo(() => ({ stage, userId, sync, syncError, syncNow, refresh, signOut }), [stage, userId, sync, syncError, syncNow, refresh, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
