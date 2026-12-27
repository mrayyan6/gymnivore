import { useState, type InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { exercise } from '@/data/exercises'
import type { BodyLog, PlanItem, Theme, UserSettings } from '@/data/types'
import { DEMO, DEMO_SITE, useAccount, type SyncState } from '@/lib/account'
import { formatDate, fromDate, toDate, today } from '@/lib/dates'
import { db } from '@/lib/db'
import { updateSettings, useRows, useSettings } from '@/lib/useData'
import { assumptionsFor, readLimited, suggestTargets, type GoalMode, type Limited } from '@/rules/nutrition'
import { Choice, MusclePicker, Select } from '@/screens/plan/controls'
import { listText } from '@/screens/plan/edit'
import { useAction } from '@/screens/plan/useAction'
import PasskeyCard from '@/screens/settings/PasskeyCard'
import ReminderCard, { HealthCard } from '@/screens/settings/ReminderCard'
import WidgetCard from '@/screens/settings/WidgetCard'
import DataTools from '@/screens/settings/DataTools'
import { Button, Card, Field, Notice, Page, Sheet } from '@/ui/kit'

type Save = (patch: Partial<UserSettings>) => Promise<boolean>
interface Part { settings: UserSettings; save: Save }

export default function Settings() {
  const settings = useSettings(), planItems = useRows('plan_items'), bodyLogs = useRows('body_logs')
  const { error, run } = useAction()
  const save: Save = (patch) => run(() => updateSettings(patch))
  if (!settings || !planItems || !bodyLogs) return <Page title="Settings">{null}</Page>
  const foodOnly = settings.food_only === true
  return (
    <Page title="Settings" sub="Changes save by themselves.">
      <div className="space-y-4">
        {error && <Notice tone="bad">{error}</Notice>}
        <AboutYou settings={settings} save={save} />
        <UsedFor settings={settings} save={save} />
        <Card className="space-y-5">
          <h2 className="text-lg font-bold">Your goal</h2>
          <Choice<GoalMode> label="Body weight" value={settings.goal_mode} onChange={(goal_mode) => void save({ goal_mode })} options={[{ value: 'gain', label: 'Gain' }, { value: 'maintain', label: 'Keep' }, { value: 'lose', label: 'Lose' }]} />
          {!foodOnly && <MusclePicker label="Priority muscles" hint="Missed workouts for these are offered first." value={settings.priority_muscles} onChange={(priority_muscles) => void save({ priority_muscles })} />}
        </Card>
        <FoodTargets settings={settings} save={save} bodyLogs={bodyLogs} />
        {!foodOnly && <Card><h2 className="text-lg font-bold">Your gym</h2><p className="mt-1 mb-4 text-soft">The equipment you have. Your plan only offers exercises you can do with it.</p><Link to="/gym" className="flex min-h-11 items-center justify-center gap-1 rounded-2xl border border-line bg-card px-4 font-semibold active:opacity-80">Open my equipment<ChevronRight aria-hidden size={18} /></Link></Card>}
        {!foodOnly && <WeightJumps settings={settings} save={save} planItems={planItems} />}
        <Card>
          <h2 className="mb-3 text-lg font-bold">Look</h2>
          <Choice<Theme> label="Theme" value={settings.theme} onChange={(theme) => void save({ theme })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Card>
        <PasskeyCard />
        {!foodOnly && !DEMO_SITE && <><WidgetCard /><ReminderCard /><HealthCard /></>}
        <DataTools foodOnly={foodOnly} />
        {!DEMO && <AccountCard />}
      </div>
    </Page>
  )
}

/** Keeps what is typed until the field is left, then saves it or says what is wrong. */
function DraftField({ value, onSave, ...p }: { label: string; hint?: string; value: string; onSave: (text: string) => Promise<string | null> } & Pick<InputHTMLAttributes<HTMLInputElement>, 'inputMode' | 'maxLength' | 'autoComplete'>) {
  const [draft, setDraft] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const leave = async () => {
    if (draft == null) return
    if (draft.trim() === value) { setDraft(null); return setProblem(null) }
    const wrong = await onSave(draft)
    setProblem(wrong)
    if (!wrong) setDraft(null)
  }
  return (
    <div>
      <Field {...p} value={draft ?? value} aria-invalid={problem != null} onChange={(e) => setDraft(e.target.value)} onBlur={() => void leave()} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      {problem && <p role="alert" className="mt-1 text-sm text-bad">{problem}</p>}
    </div>
  )
}
const NOT_SAVED = 'This was not saved. Try again.'

function NumberSetting({ field, label, hint, settings, save }: Part & { field: Exclude<Limited, 'weight_kg'>; label: string; hint?: string }) {
  const store = async (text: string) => {
    const read = readLimited(text, field)
    if ('error' in read) return read.error
    return (await save({ [field]: read.value })) ? null : NOT_SAVED
  }
  return <DraftField label={label} hint={hint} inputMode="decimal" value={settings[field] == null ? '' : String(settings[field])} onSave={store} />
}

function AboutYou({ settings, save }: Part) {
  const saveName = async (text: string) => ((await save({ display_name: text.trim() })) ? null : NOT_SAVED)
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-bold">About you</h2>
      <DraftField label="Name" maxLength={40} autoComplete="given-name" value={settings.display_name} onSave={saveName} />
      <div className="grid grid-cols-2 gap-3">
        <NumberSetting field="height_cm" label="Height (cm)" settings={settings} save={save} />
        <NumberSetting field="birth_year" label="Birth year" settings={settings} save={save} />
      </div>
      <Choice<'male' | 'female'> label="Sex" value={settings.sex} onChange={(sex) => void save({ sex })} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
      <p className="text-sm text-soft">Height, birth year and sex are only used to estimate your calories.</p>
    </Card>
  )
}

function UsedFor({ settings, save }: Part) {
  const pick = (use: 'both' | 'food') => {
    const food_only = use === 'food'
    // Gain is the start value for the gym. Without a target nobody chose it yet, so it should not push someone to eat more.
    void save(food_only && settings.kcal_target === null ? { food_only, goal_mode: 'maintain' } : { food_only })
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-bold">What you use Gymnivore for</h2>
      <Choice<'both' | 'food'> label="Show" value={settings.food_only ? 'food' : 'both'} onChange={pick} options={[{ value: 'both', label: 'Gym and food' }, { value: 'food', label: 'Only food' }]} />
      <p className="text-sm text-soft">Only food hides the workouts. Nothing is deleted, and you can switch back. Tap Suggest targets again after you change this.</p>
    </Card>
  )
}

function FoodTargets({ settings, save, bodyLogs }: Part & { bodyLogs: BodyLog[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">Daily food targets</h2>
        <div className="grid grid-cols-2 gap-3">
          <NumberSetting field="kcal_target" label="Calories" settings={settings} save={save} />
          <NumberSetting field="protein_target_g" label="Protein (g)" settings={settings} save={save} />
        </div>
        <Button className="w-full" onClick={() => setOpen(true)}>Suggest targets</Button>
      </Card>
        <Sheet title="Suggested targets" open={open} onClose={() => setOpen(false)}><SuggestTargets settings={settings} save={save} bodyLogs={bodyLogs} onClose={() => setOpen(false)} /></Sheet>
    </>
  )
}

const MODE_TEXT: Record<GoalMode, string> = { gain: 'plus 10 percent to gain slowly', maintain: 'to keep your weight', lose: 'minus 10 percent, and never more than 400, to lose slowly' }

function SuggestTargets({ settings, save, bodyLogs, onClose }: Part & { bodyLogs: BodyLog[]; onClose: () => void }) {
  const latest = bodyLogs.filter((b) => b.weight_kg != null).toSorted((a, b) => b.local_date.localeCompare(a.local_date))[0]
  const [text, setText] = useState(latest ? String(latest.weight_kg) : '')
  const { height_cm, birth_year, sex, goal_mode } = settings
  const missing = [!height_cm && 'height', !birth_year && 'birth year', !sex && 'sex'].filter((m) => typeof m === 'string')
  if (!height_cm || !birth_year || !sex) return (
    <div className="space-y-4">
      <p>Fill in your {listText(missing)} under About you first.</p>
      <Button className="w-full" onClick={onClose}>Close</Button>
    </div>
  )
  const read = readLimited(text, 'weight_kg')
  const weight_kg = 'value' in read ? read.value : null
  const result = weight_kg ? suggestTargets({ sex, height_cm, weight_kg, age: fromDate(today()).getFullYear() - birth_year }, goal_mode, assumptionsFor(settings)) : null
  const use = async () => { if (result && (await save({ kcal_target: result.kcal, protein_target_g: result.protein_g }))) onClose() }
  return (
    <div className="space-y-4">
      <Field label="Body weight (kg)" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} hint={latest ? `Last logged on ${formatDate(latest.local_date, { day: 'numeric', month: 'long' })}.` : 'Only used for this sum. You can log your weight on the Progress screen.'} />
      {'error' in read && <p role="alert" className="text-sm text-bad">{read.error}</p>}
      {result && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <p><span className="block font-num text-4xl font-semibold tabular-nums">{result.kcal}</span>calories</p>
            <p><span className="block font-num text-4xl font-semibold tabular-nums">{result.protein_g} g</span>protein</p>
          </div>
          <p className="text-soft">You use about {result.needs} calories a day. The target is that number {MODE_TEXT[goal_mode]}. It assumes a normal day {settings.food_only ? 'without sport' : 'and 4 hours of lifting a week'}. Add walks and other sport on the Food screen, and the target goes up that day. It is a starting point, so watch your weight for two weeks.</p>
        </>
      )}
      <Button look="main" className="w-full" disabled={!result} onClick={() => void use()}>Use these targets</Button>
      <Button className="w-full" onClick={onClose}>Cancel</Button>
    </div>
  )
}

const JUMPS = [0.5, 1, 1.25, 2, 2.5, 4, 5, 7.5, 10]

function WeightJumps({ settings, save, planItems }: Part & { planItems: PlanItem[] }) {
  const [open, setOpen] = useState(false)
  const own = settings.weight_steps
  const list = [...new Set([...planItems.map((p) => p.exercise_id), ...Object.keys(own)])].map(exercise).filter((e) => e.kind !== 'time').toSorted((a, b) => a.name.localeCompare(b.name))
  const set = (id: string, step: number) => {
    const rest = Object.fromEntries(Object.entries(own).filter(([key]) => key !== id))
    void save({ weight_steps: step === exercise(id).step ? rest : { ...rest, [id]: step } })
  }
  return (
    <Card>
      <h2 className="text-lg font-bold">Weight jumps</h2>
      <p className="mt-1 mb-4 text-soft">The smallest step each machine or dumbbell rack allows. The app uses it when it is time to go heavier.</p>
      <Button className="w-full" onClick={() => setOpen(true)}>Change weight jumps</Button>
      <Sheet title="Weight jumps" open={open} onClose={() => setOpen(false)}>
        {list.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {list.map((e) => {
              const now = own[e.id] ?? e.step
              return (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">{e.name}{e.load === 'per hand' && <span className="block text-sm text-soft">Each hand</span>}</span>
                  <Select label={`Jump for ${e.name}`} hideLabel className="w-32 shrink-0" value={now} onChange={(ev) => set(e.id, Number(ev.target.value))}>
                    {[...new Set([...JUMPS, e.step, now])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} kg</option>)}
                  </Select>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-soft">Your plan has no exercises with weight yet.</p>}
        <Button look="main" className="mt-4 w-full" onClick={() => setOpen(false)}>Done</Button>
      </Sheet>
    </Card>
  )
}

const SYNC_TEXT: Record<SyncState, string> = {
  synced: 'Everything is saved to your account.', syncing: 'Syncing now.', waiting: 'Waiting to sync.', offline: 'You are offline. Changes are saved on this device and sync later.', error: 'The last sync did not work. Your changes are safe on this device.',
}
const moment = (ms: number) => { const d = new Date(ms); return `${formatDate(toDate(d), { day: 'numeric', month: 'long' })} at ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` }

function AccountCard() {
  const { sync, syncError, syncNow, signOut } = useAccount()
  const state = useLiveQuery(async () => ({ unsent: await db().pending.count(), last: (await db().meta.get('last_sync'))?.value }))
  const [leaving, setLeaving] = useState<'here' | 'everywhere' | null>(null)
  const [busy, setBusy] = useState(false)
  const [noSignal, setNoSignal] = useState(false)
  if (!state) return null
  const { unsent, last } = state
  const changes = `${unsent} ${unsent === 1 ? 'change' : 'changes'}`
  // The app can start offline or with old unsent changes before the first sync, so the sync state alone is not enough.
  const offline = sync === 'offline' || !navigator.onLine
  const shown: SyncState = offline ? 'offline' : sync === 'synced' && unsent > 0 ? 'waiting' : sync
  const leave = async () => {
    if (leaving === 'everywhere' && !navigator.onLine) return setNoSignal(true)
    setBusy(true)
    if (!(await signOut(leaving === 'everywhere'))) { setBusy(false); setNoSignal(true) }
  }
  return (
    <>
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">Sync and sign in</h2>
        <div role="status">
          <p>{SYNC_TEXT[shown]}</p>
          <p className="text-soft">{typeof last === 'number' ? `Last synced on ${moment(last)}.` : 'Not synced yet.'}{unsent > 0 && ` ${changes} not sent yet.`}</p>
        </div>
        {sync === 'error' && syncError && <Notice tone="bad">{syncError}</Notice>}
        <Button className="w-full" disabled={sync === 'syncing'} onClick={() => void syncNow()}>Sync now</Button>
        <Button className="w-full" onClick={() => setLeaving('here')}>Sign out</Button>
        <Button className="w-full" disabled={offline} onClick={() => setLeaving('everywhere')}>Sign out on all devices</Button>
        {offline && <p className="text-sm text-soft">Signing out on all devices needs internet.</p>}
      </Card>
        <Sheet title={leaving === 'everywhere' ? 'Sign out on all devices?' : 'Sign out?'} open={leaving != null} onClose={() => { setLeaving(null); setNoSignal(false) }}>
          <div className="space-y-3">
            {unsent > 0
              ? <Notice tone="bad">{changes} on this device {unsent === 1 ? 'has' : 'have'} not been sent. Signing out now deletes {unsent === 1 ? 'it' : 'them'} for good.</Notice>
              : <p>Everything on this device is already in your account.</p>}
            {noSignal && <Notice tone="bad">The other devices could not be signed out. Check your internet and try again.</Notice>}
          <p className="text-soft">{leaving === 'everywhere' ? 'Every phone and computer will need your password and a 6 digit code again. Changes on other devices that were not sent may be lost.' : 'You will need your password and a 6 digit code to sign in here again.'}</p>
            {unsent > 0 && <Button look="main" className="w-full" disabled={offline || busy || sync === 'syncing'} onClick={() => void syncNow()}>{offline ? 'Connect to the internet to sync first' : sync === 'syncing' ? 'Syncing' : 'Sync first'}</Button>}
            <Button look="danger" className="w-full" disabled={busy || (leaving === 'everywhere' && offline)} onClick={() => void leave()}>{unsent > 0 ? 'Sign out and lose them' : 'Sign out'}</Button>
            <Button className="w-full" disabled={busy} onClick={() => setLeaving(null)}>Stay signed in</Button>
          </div>
        </Sheet>
    </>
  )
}
