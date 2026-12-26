import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { DAY_NAMES, WEEKDAYS } from '@/data/basePlan'
import { muscleLabel, exercise } from '@/data/exercises'
import { useAccount } from '@/lib/account'
import { addDays, daysBetween, formatDate, today as todayNow, weekdayOf } from '@/lib/dates'
import { updateSettings, useRows, useSettings } from '@/lib/useData'
import { activeFocus, dayPlan, missedWorkouts } from '@/rules/plan'
import { Bar, Button, Card, IconButton, Notice, Page, plate, Ring } from '@/ui/kit'
import { CoachButton } from './coach/Coach'
import { AddExercise } from './day/AddExercise'
import { EffortQuestion, ExerciseCard, ExerciseRow, type Run } from './day/ExerciseCard'
import { buildDay, chooseDay, isDate, isDone, isFinished, needsWeight, doneValues, normalWeekday, startedOn, tally, type DayData, type DayView } from './day/model'
import { lastDone, logDay, type DayRef, type Undo } from './day/store'
import { SwitchDay } from './day/SwitchDay'
import { count } from './day/text'
import { WorkoutEnd } from './day/WorkoutEnd'
import { Thumb } from './guide/figure/Figure'
import HowTo from './guide/HowTo'

export default function Day() {
  const { date } = useParams()
  if (!isDate(date)) {
    return <Page title="This date does not exist"><p className="mb-4">Check the address, or go to today.</p><Link to="/today" className="inline-flex min-h-11 items-center font-semibold text-accent">Open today</Link></Page>
  }
  return <DayScreen key={date} date={date} />
}

function DayScreen({ date }: { date: string }) {
  const go = useNavigate()
  const settings = useSettings(), planItems = useRows('plan_items'), focuses = useRows('focuses'), workouts = useRows('workouts'), sets = useRows('sets')
  const ready = settings && planItems && focuses && workouts && sets
  const step = (n: number, label: string, Icon: typeof ChevronLeft) => <IconButton label={label} onClick={() => void go(`/day/${addDays(date, n)}`, { replace: true })}><Icon size={24} /></IconButton>
  const arrows = <div className="-mr-2 flex shrink-0">{step(-1, 'Previous day', ChevronLeft)}{step(1, 'Next day', ChevronRight)}</div>
  if (!ready) return <Page title={formatDate(date)} action={arrows}><p className="text-soft" aria-busy="true">Loading this day</p></Page>
  return <DayContent data={{ date, settings, planItems, focuses, workouts, sets }} arrows={arrows} />
}

type Message = { text: string; undo?: Undo } | { error: string }

function DayContent({ data, arrows }: { data: DayData; arrows: ReactNode }) {
  const { date, settings, planItems, focuses } = data
  const today = todayNow()
  const [added, setAdded] = useState<string[]>([])
  const [sheet, setSheet] = useState<'add' | 'switch' | null>(null)
  const [howTo, setHowTo] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [opened, setOpened] = useState<string | null>(null)

  const view = buildDay(data, today, added)
  const { plan, when } = view
  const entries = view.groups.flatMap((g) => g.entries)
  const totals = tally(entries)
  const hasLogs = view.workouts.length > 0
  const dayRef: DayRef = { date, weekday: plan.weekday, focusId: activeFocus(focuses, date)?.id ?? null }
  const start = startedOn(data.workouts, data.sets, settings.comeback_start)
  const missed = when === 'today' && !hasLogs && start ? missedWorkouts({ ...data, startedOn: start, priority: settings.priority_muscles })[0] : undefined

  const run: Run = async (text, job) => {
    try {
      const undo = await job()
      if (undo) setMessage({ text, undo })
      return true
    } catch (e) {
      setMessage({ error: `Not saved. ${e instanceof Error && e.message ? e.message : 'Try again.'}` })
      return false
    }
  }
  const pickDay = (weekday: number | null) => run('', async () => { await updateSettings({ day_overrides: chooseDay(settings, date, weekday) }) })

  /** "Yes, done" on the evening reminder. Works once, for today or for yesterday after midnight. */
  const logAll = async () => {
    const left = entries.filter((e) => e.slots.some((x) => !x.row) && needsWeight(e.exercise, doneValues(e).weight)).length
    try {
      const saved = await logDay(dayRef, entries)
      const rest = left ? ` ${count(left, 'exercise')} still ${left === 1 ? 'needs' : 'need'} a weight.` : ''
      setMessage(saved ? { text: `Well done! Logged ${count(saved.sets, 'set')} as planned.${rest}`, undo: saved.undo } : { text: left ? `Nothing logged yet.${rest}` : 'Everything was logged already.' })
    } catch (e) { setMessage({ error: `Not saved. ${e instanceof Error && e.message ? e.message : 'Try again.'}` }) }
  }
  useDoneLink(when !== 'future' && daysBetween(date, today) <= 1 && !view.starts && entries.length > 0, logAll)

  const title = view.imported ? 'Imported from FitNotes' : view.starts && !entries.length ? 'Almost time' : !view.planCounts ? hasLogs && 'Logged workout' : entries.length && !plan.weekday ? 'Extra exercises' : (entries.length > 0 && DAY_NAMES[plan.weekday]) || 'Rest day'
  const day = when === 'today' ? `Today, ${formatDate(date)}` : formatDate(date)
  const finished = isFinished(view.workouts)
  // The same exercise as "Next" on the home screen widget
  const next = when === 'today' && !finished ? entries.find((e) => e.slots.some((s) => !s.row)) : undefined
  const main = [...entries].sort((a, b) => b.slots.length - a.slots.length)[0]?.exercise.muscle
  // Asked about the exercise that was finished last, until it has an answer
  const lastSet = when === 'today' && !finished ? entries.filter((e) => e.slots.length && e.slots.every((s) => s.row)).flatMap((e) => { const row = lastDone(e); return row ? [{ entry: e, row }] : [] }).sort((a, b) => (b.row.done_at ?? '').localeCompare(a.row.done_at ?? ''))[0] : undefined
  const card = { dayRef, when, run, onHowTo: setHowTo }

  return (
    <Page title={title || day} sub={title ? day : undefined} action={arrows} glow={next?.exercise.muscle ?? main ?? 'back'}>
      {totals.planned > 0 && when !== 'future' && !view.imported && <Progress view={view} />}
      <div className="space-y-3">
        {plan.easyWeek && plan.items.length > 0 && <Notice>Easy week {plan.easyWeek} of 2. Fewer sets and lighter weights while you get back into it.</Notice>}
        {when === 'future' && plan.items.length > 0 && <Notice>This is a preview. Targets can change with what you do before this day.</Notice>}
        {when === 'past' && !view.imported && plan.items.length > 0 && entries.length > 0 && !hasLogs && <Notice>Nothing was logged on this day. You can still add it.</Notice>}
        {!entries.length && (view.starts ? <StartCard start={view.starts} date={date} data={data} /> : <EmptyDay when={when} noPlan={!planItems.length} rest={view.planCounts} />)}
        {lastSet && <EffortQuestion key={lastSet.row.id} entry={lastSet.entry} row={lastSet.row} run={run} />}
        {next && <ExerciseCard key={next.exercise.id} entry={next} next {...card} />}
        {entries.filter((e) => e !== next).map((e) => (opened === e.exercise.id
          ? <ExerciseCard key={e.exercise.id} entry={e} next={false} {...card} onClose={() => setOpened(null)} />
          : <ExerciseRow key={e.exercise.id} entry={e} onHowTo={setHowTo} onOpen={() => setOpened(e.exercise.id)} />))}
      </div>

      {missed && (
        <Card className="mt-6">
          <h2 className="text-lg font-semibold">Missed on {WEEKDAYS[weekdayOf(missed.date)]}: {DAY_NAMES[missed.weekday].toLowerCase()}</h2>
          <p className="mb-3 text-soft">{plan.items.length ? 'You can do it today in place of the plan above. You do not have to catch up.' : 'You can do it today. You do not have to catch up.'}</p>
          <Button className="w-full" onClick={() => void pickDay(missed.weekday)}>{plan.items.length ? 'Do it today instead' : 'Do it today'}</Button>
        </Card>
      )}

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <CoachButton className="sm:col-span-2" />
        {when !== 'future' && <Button onClick={() => setSheet('add')}>Add another exercise</Button>}
        <Button onClick={() => setSheet('switch')}>Do a different day</Button>
      </div>

      {hasLogs && <WorkoutEnd key={view.workouts[0].id} workouts={view.workouts} sets={data.sets.filter((s) => s.local_date === date)} totals={totals} run={run} />}

      <AddExercise open={sheet === 'add'} inDay={new Set(entries.map((e) => e.exercise.id))} onPick={(id) => { setAdded([...added, id]); setOpened(id) }} onClose={() => setSheet(null)} />
      <SwitchDay open={sheet === 'switch'} planItems={planItems} current={view.planCounts ? plan.weekday : null} changed={view.planCounts && plan.weekday !== normalWeekday(date, settings.training_days)} hasLogs={hasLogs} onPick={(d) => void pickDay(d)} onClose={() => setSheet(null)} />
      {howTo && <HowTo exerciseId={howTo} open onClose={() => setHowTo(null)} />}
      {message && <div className="h-14" />}
      {message && <MessageBar message={message} onClose={() => setMessage(null)} onUndo={(undo) => void run('', undo).then((ok) => { if (ok) setMessage(null) })} />}
    </Page>
  )
}

/** Runs once when the page was opened with ?done=1, after the sync, so a set from another phone is not logged twice. */
function useDoneLink(possible: boolean, job: () => Promise<void>) {
  const [params, setParams] = useSearchParams()
  const { sync } = useAccount()
  const ran = useRef(false)
  const ready = params.get('done') === '1' && sync !== 'syncing'
  useEffect(() => {
    if (!ready || ran.current) return
    ran.current = true
    setParams({}, { replace: true })
    if (possible) void job().finally(() => { ran.current = false })
    else ran.current = false
  }, [ready])
}

/** All sets in one ring, and how far each muscle is */
function Progress({ view }: { view: DayView }) {
  const all = tally(view.groups.flatMap((g) => g.entries))
  return (
    <section aria-label="Sets done" className="mb-5 flex items-center gap-5">
      <Ring value={all.done / all.planned} colour="var(--main)" size={112} width={11}>
        <span className="font-num text-4xl font-semibold tabular-nums">{all.done}</span>
        <span className="text-xs text-soft">of {count(all.planned, 'set')}</span>
      </Ring>
      <ul className="min-w-0 flex-1 space-y-2">
        {view.groups.map(({ muscle, entries }) => {
          const rows = entries.flatMap((e) => e.slots), done = rows.filter((s) => s.row && isDone(s.row)).length
          return <li key={muscle}><p className="mb-1 flex justify-between gap-2 leading-none"><span>{muscleLabel(muscle)}</span><span className="font-num text-lg leading-none font-semibold tabular-nums">{done} of {rows.length}</span></p><Bar value={rows.length ? done / rows.length : 0} colour={`var(--${muscle})`} /></li>
        })}
      </ul>
    </section>
  )
}

/** Shown on the days before the first training day */
function StartCard({ start, date, data }: { start: string; date: string; data: DayData }) {
  const days = daysBetween(date, start), first = dayPlan({ ...data, date: start }), lead = first.items[0] && exercise(first.items[0].exercise_id)
  return (
    <section className="on-fill fill overflow-hidden rounded-4xl p-5" style={plate(lead?.muscle ?? 'back')}>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-soft">{days === 1 ? 'Tomorrow' : `${days} days to go`}</p>
          <h2 className="text-3xl leading-tight font-bold">Starts {WEEKDAYS[weekdayOf(start)]}</h2>
          <p className="mt-1 text-lg">{formatDate(start, { day: 'numeric', month: 'long' })}{first.items.length > 0 && `, ${(DAY_NAMES[first.weekday] ?? '').toLowerCase()} with ${count(first.items.reduce((n, i) => n + i.sets, 0), 'set')}`}</p>
        </div>
        {lead && <div className="flex w-2/5 shrink-0 items-center justify-end"><Thumb exercise={lead} className="max-h-40" /></div>}
      </div>
      <p className="mt-3">Rest until then. Nothing counts as missed before you start.</p>
      <Link to={`/day/${start}`} className="mt-4 flex min-h-14 items-center justify-center rounded-2xl bg-main px-4 text-lg font-semibold text-on-main active:opacity-80">See the first workout</Link>
    </section>
  )
}

function EmptyDay({ when, noPlan, rest }: { when: 'past' | 'today' | 'future'; noPlan: boolean; rest: boolean }) {
  if (noPlan && when !== 'past') {
    return <Card><p className="mb-1 text-lg font-semibold">No weekly plan yet</p><p className="text-soft">Add exercises to your week first, or add one exercise below.</p><Link to="/plan" className="inline-flex min-h-11 items-center font-semibold text-accent">Open your plan</Link></Card>
  }
  if (when === 'past') return <Card><p className="text-lg font-semibold">{rest ? 'Rest day' : 'Nothing logged on this day'}</p><p className="text-soft">If you trained, add an exercise below.</p></Card>
  return <Card><p className="text-lg font-semibold">Rest day</p><p className="text-soft">{when === 'today' ? 'Nothing is planned. If you want to train, choose a different day or add an exercise.' : 'Nothing is planned. You can choose a different day below.'}</p></Card>
}

/** Sits above the bottom menu, within reach of the thumb. */
function MessageBar({ message, onUndo, onClose }: { message: Message; onUndo: (undo: Undo) => void; onClose: () => void }) {
  const failed = 'error' in message
  const undo = 'undo' in message ? message.undo : undefined
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 px-3 md:bottom-4 md:left-52">
      <div role={failed ? 'alert' : 'status'} className={`mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border bg-card py-1 pr-1 pl-4 ${failed ? 'border-bad text-bad' : 'border-ink'}`}>
        <span className="min-w-0 flex-1">{failed ? message.error : message.text}</span>
        {undo && <Button look="quiet" onClick={() => onUndo(undo)}>Undo</Button>}
        <IconButton label="Close this message" onClick={onClose}><X size={18} /></IconButton>
      </div>
    </div>
  )
}
