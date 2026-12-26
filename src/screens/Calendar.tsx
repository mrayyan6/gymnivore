import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, ChevronLeft, ChevronRight, Circle, Contrast, X } from 'lucide-react'
import { WEEKDAYS } from '@/data/basePlan'
import { MUSCLES, muscleLabel } from '@/data/exercises'
import type { Muscle } from '@/data/types'
import { formatDate, monthOf, today as todayNow } from '@/lib/dates'
import { useRows, useSettings } from '@/lib/useData'
import { Button, cx, IconButton, Page, Plate, plate } from '@/ui/kit'
import { isDate } from './day/model'
import { buildMonth, monthGrid, nextMonth, previousMonth, type CalendarDay, type DayState } from './day/month'
import { count } from './day/text'

const STATES: Record<DayState, { text: string; mark: ReactNode }> = {
  done: { text: 'Done', mark: <Check size={14} strokeWidth={3} className="text-good" /> },
  partly: { text: 'Partly done', mark: <Contrast size={14} strokeWidth={2.5} className="text-warn" /> },
  planned: { text: 'Planned', mark: <Circle size={12} className="text-soft" /> },
  missed: { text: 'Missed', mark: <X size={14} strokeWidth={3} className="text-bad" /> },
  rest: { text: 'Rest day', mark: null },
  none: { text: 'Nothing logged', mark: null },
}
const MAX_PLATES = 4

export default function Calendar() {
  const today = todayNow()
  const [params, setParams] = useSearchParams()
  const asked = `${params.get('month')}-01`
  const month = isDate(asked) ? asked : monthOf(today)
  const show = (m: string) => setParams({ month: m.slice(0, 7) }, { replace: true })
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const settings = useSettings(), planItems = useRows('plan_items'), focuses = useRows('focuses'), workouts = useRows('workouts'), sets = useRows('sets')
  const view = settings && planItems && focuses && workouts && sets ? buildMonth(month, today, { settings, planItems, focuses, workouts, sets }) : null
  const name = formatDate(month, { month: 'long', year: 'numeric' })

  return (
    <Page title={name} action={
      <div className="-mr-2 flex shrink-0 items-center">
        {month !== monthOf(today) && <Button look="quiet" className="px-3" onClick={() => show(today)}>Today</Button>}
        <IconButton label="Previous month" onClick={() => show(previousMonth(month))}><ChevronLeft size={24} /></IconButton>
        <IconButton label="Next month" onClick={() => show(nextMonth(month))}><ChevronRight size={24} /></IconButton>
      </div>
    }>
      <div className="-mx-2 sm:mx-0">
        <div aria-hidden className="mb-1 grid grid-cols-7 gap-0.5 text-center text-sm text-soft sm:gap-1">{WEEKDAYS.slice(1).map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
        <ol aria-label={name} aria-busy={!view} className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {(view?.days ?? monthGrid(month).map(() => null)).map((day, i) => <li key={day?.date ?? `blank${i}`} className="min-h-16 sm:min-h-20">{day && <DayCell day={day} isToday={day.date === today} muscle={muscle} />}</li>)}
        </ol>
      </div>
      {view && (
        <>
          <p className="mt-4 text-lg">{view.workouts
            ? <><Big n={view.workouts} /> {view.workouts === 1 ? 'workout' : 'workouts'}, <Big n={view.sets} /> {view.sets === 1 ? 'set' : 'sets'}</>
            : month > today ? 'Nothing logged yet. Tap a day to see its plan.' : 'No workouts logged this month.'}</p>
          <ul aria-label="What the marks mean" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
            {(['done', 'partly', 'planned', 'missed'] as const).map((s) => <li key={s} className="inline-flex items-center gap-1.5">{STATES[s].mark}{STATES[s].text}</li>)}
            <li>No mark: rest, or before you started</li>
          </ul>
          <h2 className="mt-6 mb-1 text-lg font-semibold">Muscles</h2>
          <p className="mb-2 text-soft" aria-live="polite">{muscle ? `${muscleLabel(muscle)}: ${count(view.perMuscle[muscle], 'day')} this month. Tap it again to show all.` : 'Tap one to highlight its days.'}</p>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={muscle === id} style={plate(id)} onClick={() => setMuscle(muscle === id ? null : id)}
                className={cx('tint inline-flex min-h-11 items-center gap-2 rounded-2xl border px-3', muscle === id ? 'border-ink font-semibold' : 'border-transparent')}>
                <Plate muscle={id} />{label}<span className="font-num text-soft tabular-nums">{view.perMuscle[id]}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Page>
  )
}

const Big = ({ n }: { n: number }) => <span className="font-num text-2xl font-semibold tabular-nums">{n}</span>

function DayCell({ day: { date, state, muscles }, isToday, muscle }: { day: CalendarDay; isToday: boolean; muscle: Muscle | null }) {
  // A trained day gets the colour of its main muscle
  const lead = muscles[0]
  const match = muscle !== null && muscles.includes(muscle)
  const label = [formatDate(date), isToday && 'today', STATES[state].text.toLowerCase(), muscles.map(muscleLabel).join(', ')].filter(Boolean).join(', ')
  return (
    <Link to={`/day/${date}`} aria-label={label} aria-current={isToday ? 'date' : undefined} style={lead ? { ...plate(lead), '--tint': '34%' } as CSSProperties : undefined}
      className={cx('flex h-full flex-col rounded-xl border p-1 active:opacity-80 sm:p-1.5', lead && 'tint', isToday ? 'border-2 border-main' : match ? 'border-ink' : lead ? 'border-transparent' : 'border-line bg-card/60', muscle && !match && 'opacity-40')}>
      <span className="flex items-center justify-between">
        <span className={cx('font-num font-semibold tabular-nums', isToday ? 'rounded-md bg-main px-1 text-on-main' : !muscles.length && 'text-soft')}>{Number(date.slice(8))}</span>
        {STATES[state].mark}
      </span>
      <span className="mt-auto flex flex-wrap items-center gap-0.5 [&_svg]:sm:size-3">
        {muscles.slice(0, MAX_PLATES).map((m) => <Plate key={m} muscle={m} size={8} />)}
        {muscles.length > MAX_PLATES && <span className="font-num text-xs leading-none font-semibold text-soft">+{muscles.length - MAX_PLATES}</span>}
      </span>
    </Link>
  )
}
