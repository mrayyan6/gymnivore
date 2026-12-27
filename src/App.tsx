import { lazy, Suspense, useEffect } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router'
import { CalendarDays, ChartLine, ClipboardList, CloudOff, ListChecks, RefreshCw, Settings as Cog, TriangleAlert, Utensils } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useAccount } from '@/lib/account'
import { today } from '@/lib/dates'
import { useOwnExercises, useSettings } from '@/lib/useData'
import Day from '@/screens/Day'
import Food from '@/screens/Food'
import { EnterCode, SetUpCode, SignIn } from '@/screens/SignIn'
import { useWidgetSnapshot } from '@/widget/useWidgetSnapshot'
import { ErrorBoundary } from '@/ui/ErrorBoundary'
import { Button, cx } from '@/ui/kit'

// Today and Food open at once. The rest is loaded when it is needed, and kept on the phone for the gym without internet.
const CalendarScreen = lazy(() => import('@/screens/Calendar')), Gym = lazy(() => import('@/screens/Gym')), Plan = lazy(() => import('@/screens/Plan'))
// Written out here, so a normal build can leave the banner out.
const DemoBanner = import.meta.env.MODE === 'demo' ? lazy(() => import('@/demo/Banner')) : null
const Progress = lazy(() => import('@/screens/Progress')), SettingsScreen = lazy(() => import('@/screens/Settings'))

const MAIN = [
  { to: '/today', label: 'Today', icon: ListChecks }, { to: '/calendar', label: 'Calendar', icon: CalendarDays }, { to: '/food', label: 'Food', icon: Utensils },
  { to: '/progress', label: 'Progress', icon: ChartLine }, { to: '/plan', label: 'Plan', icon: ClipboardList },
]
/** The gym's equipment opens from Settings, because it rarely changes. */
const MORE = [{ to: '/settings', label: 'Settings', icon: Cog }]
/** For someone who only tracks food */
const FOOD_ONLY = [...MAIN, ...MORE].filter(({ to }) => ['/food', '/progress', '/settings'].includes(to))

function useTheme() {
  const theme = useSettings()?.theme ?? 'system'
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const on = theme === 'dark' || (theme === 'system' && dark.matches)
      document.documentElement.dataset.theme = on ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#07080a' : '#fff6e6')
    }
    apply(); dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [theme])
}

function SyncBadge() {
  const { sync, syncNow } = useAccount()
  if (sync === 'synced') return null
  const [Icon, text] = sync === 'offline' ? [CloudOff, 'Offline, saved on this device'] : sync === 'error' ? [TriangleAlert, 'Not synced, tap to retry'] : [RefreshCw, sync === 'syncing' ? 'Syncing' : 'Saving']
  return <button type="button" onClick={() => void syncNow()} className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-2 text-sm text-soft"><Icon size={16} />{text}</button>
}

function UpdateBar() {
  const { sync } = useAccount()
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW()
  if (!ready) return null
  return <div className="flex items-center justify-between gap-3 bg-main px-4 py-2 text-on-main"><span>A new version is ready.</span><Button disabled={sync !== 'synced'} onClick={() => void updateServiceWorker(true)}>{sync === 'synced' ? 'Update' : 'Syncing first'}</Button></div>
}

/** The rings and the dumbbell of the app icon, without its background */
const Mark = () => (
  <svg aria-hidden viewBox="0 0 512 512" className="size-7" fill="none" strokeWidth="44" strokeLinecap="round">
    <path d="M256.00 46.00A210 210 0 1 1 49.19 219.53" className="stroke-main" /><path d="M256.00 110.00A146 146 0 1 1 206.07 393.20" style={{ stroke: '#4f86ff' }} /><path d="M221.21,278.91L278.91,221.21L290.79,233.09L233.09,290.79ZM187.27,267.03L192.36,261.94A8.40,8.40 0 0 1 204.24,261.94L250.06,307.76A8.40,8.40 0 0 1 250.06,319.64L244.97,324.73A8.40,8.40 0 0 1 233.09,324.73L187.27,278.91A8.40,8.40 0 0 1 187.27,267.03ZM261.94,192.36L267.03,187.27A8.40,8.40 0 0 1 278.91,187.27L324.73,233.09A8.40,8.40 0 0 1 324.73,244.97L319.64,250.06A8.40,8.40 0 0 1 307.76,250.06L261.94,204.24A8.40,8.40 0 0 1 261.94,192.36ZM181.33,293.34L183.88,290.79A7.20,7.20 0 0 1 194.06,290.79L221.21,317.94A7.20,7.20 0 0 1 221.21,328.12L218.66,330.67A7.20,7.20 0 0 1 208.48,330.67L181.33,303.52A7.20,7.20 0 0 1 181.33,293.34ZM290.79,183.88L293.34,181.33A7.20,7.20 0 0 1 303.52,181.33L330.67,208.48A7.20,7.20 0 0 1 330.67,218.66L328.12,221.21A7.20,7.20 0 0 1 317.94,221.21L290.79,194.06A7.20,7.20 0 0 1 290.79,183.88Z" className="fill-ink" />
  </svg>
)

/** The Android app sends steps and workouts a few seconds after it opens, so look once more. */
const PHONE_SENDS = 12_000
function useLaterSync() {
  const { syncNow } = useAccount()
  useEffect(() => { if (!/Android/i.test(navigator.userAgent)) return; const t = setTimeout(() => void syncNow(), PHONE_SENDS); return () => clearTimeout(t) }, [syncNow])
}

function Shell() {
  useLaterSync()
  useTheme()
  const own = useOwnExercises(), settings = useSettings()
  const foodOnly = settings?.food_only === true, main = foodOnly ? FOOD_ONLY : MAIN, more = foodOnly ? [] : MORE
  useWidgetSnapshot(own)
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const isToday = pathname === `/day/${today()}`
  const link = (to: string) => ({ isActive }: { isActive: boolean }) => cx('flex items-center rounded-2xl', isActive || (to === '/today' && isToday) ? 'text-accent' : 'text-soft')
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-52 shrink-0 flex-col gap-1 border-r border-line px-3 py-5 md:flex">
        <p className="mb-4 px-3 text-xl font-bold">Gym Coach</p>
        {[...main, ...more].map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={(s) => cx(link(to)(s), 'min-h-11 gap-3 px-3 font-medium')}><Icon size={20} />{label}</NavLink>)}
        <div className="mt-auto"><SyncBadge /></div>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <UpdateBar />
        {DemoBanner && <Suspense fallback={null}><DemoBanner /></Suspense>}
        <div className="relative z-10 flex items-center gap-1 pt-[max(0.25rem,env(safe-area-inset-top))] pr-2 pl-4 md:hidden">
          <p className="mr-auto flex items-center gap-2 font-bold"><Mark />Gym Coach</p>
          <SyncBadge />
          {more.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={(s) => cx(link(to)(s), 'min-h-11 min-w-14 flex-col justify-center text-xs font-medium')}><Icon size={21} />{label}</NavLink>)}
        </div>
        {own && settings && <ErrorBoundary key={pathname}><Suspense fallback={null}>{foodOnly ? <Routes>
          <Route path="/food" element={<Food />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/food" replace />} />
        </Routes> : <Routes>
          <Route path="/today" element={<Navigate to={`/day/${today()}`} replace />} />
          <Route path="/day/:date" element={<Day />} />
          <Route path="/calendar" element={<CalendarScreen />} />
          <Route path="/food" element={<Food />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/gym" element={<Gym />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>}</Suspense></ErrorBoundary>}
      </div>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 grid auto-cols-fr grid-flow-col border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {main.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={(s) => cx(link(to)(s), 'min-h-16 flex-col justify-center gap-0.5 text-xs font-medium')}><Icon size={22} />{label}</NavLink>)}
      </nav>
    </div>
  )
}

export default function App() {
  const { stage } = useAccount()
  if (stage === 'loading') return <p className="grid min-h-dvh place-items-center text-soft">Opening Gym Coach</p>
  if (stage === 'signin') return <SignIn />
  if (stage === 'enrol') return <SetUpCode />
  if (stage === 'code') return <EnterCode />
  return <Shell />
}
