import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, formatDate } from '@/lib/dates'
import { ACTIVITIES, activityText } from '@/rules/activity'
import { whole } from '@/screens/food/logic'
import { Amounts, macroText } from '@/screens/food/parts'
import { Card, cx, IconButton } from '@/ui/kit'
import { mondayOf } from './data'
import { buildWeek, type WeekDay, type WeekInput } from './week'

const day = (date: string, o: Intl.DateTimeFormatOptions) => formatDate(date, o)
const long = (date: string) => day(date, { weekday: 'long', day: 'numeric', month: 'short' })
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** "Legs, 14 sets" and "Run, 30 min" */
const did = (d: WeekDay) => [d.workout && `${d.workout}, ${count(d.sets, 'set')}`, ...d.moves.map((a) => [ACTIVITIES[a.kind].label, activityText(a)].filter(Boolean).join(', '))].filter((t): t is string => Boolean(t))

/** One bar for each day, with a line at the target. Tap a day to see its numbers. */
function Bars({ days, target, chosen, today, onPick }: { days: WeekDay[]; target: number | null; chosen: string; today: string; onPick: (date: string) => void }) {
  const top = Math.max(1000, (target ?? 0) * 1.2, ...days.map((d) => d.kcal * 1.08)), height = (kcal: number) => `${(kcal / top) * 100}%`
  return (
    <div>
      <div className="relative h-40">
        {target !== null && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-ink/60" style={{ bottom: height(target) }}>
            <span className="absolute right-0 bottom-0.5 rounded bg-card px-1 text-xs text-soft tabular-nums">Target {whole(target)}</span>
          </div>
        )}
        <div className="grid h-full grid-cols-7 border-b border-line">
          {days.map((d) => (
            <button key={d.date} type="button" aria-pressed={d.date === chosen} disabled={d.date > today} onClick={() => onPick(d.date)} onMouseEnter={() => d.date <= today && onPick(d.date)}
              aria-label={`${long(d.date)}, ${d.logged ? `${whole(d.kcal)} calories` : 'nothing logged'}`} className={cx('flex h-full items-end justify-center rounded-t-lg', d.date === chosen && 'bg-sunk')}>
              {d.logged && <span className={cx('w-6 rounded-t bg-accent', d.date === today && 'opacity-60')} style={{ height: height(d.kcal) }} />}
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-1 grid grid-cols-7 text-center text-xs text-soft">{days.map((d) => <span key={d.date} className={cx(d.date === today && 'font-semibold text-ink')}>{day(d.date, { weekday: 'short' })}</span>)}</div>
    </div>
  )
}

export function WeekCard({ today, input }: { today: string; input: WeekInput }) {
  const [monday, setMonday] = useState(mondayOf(today))
  const [picked, setPicked] = useState(today)
  const week = useMemo(() => buildWeek(monday, today, input), [monday, today, input])
  const chosen = week.days.find((d) => d.date === picked) ?? week.days[0], { average } = week
  const go = (n: number) => { const to = addDays(monday, n); setMonday(to); setPicked(to === mondayOf(today) ? today : to) }
  const food = week.days.some((d) => d.logged), active = week.days.filter((d) => did(d).length)
  return (
    <Card className="space-y-4">
      <div className="-my-1 flex items-center justify-between">
        <IconButton label="Earlier week" onClick={() => go(-7)}><ChevronLeft size={22} /></IconButton>
        <p className="font-semibold" aria-live="polite">{day(monday, { day: 'numeric', month: 'short' })} to {day(addDays(monday, 6), { day: 'numeric', month: 'short' })}</p>
        <IconButton label="Later week" disabled={monday === mondayOf(today)} onClick={() => go(7)}><ChevronRight size={22} /></IconButton>
      </div>
      <div>
        <p className="text-sm text-soft">{average ? `Average of ${count(average.days, 'full day')}` : 'Average a day'}</p>
        {average ? <Amounts kcal={average.kcal} protein={average.protein} carbs={average.carbs} fat={average.fat} big /> : <p>{food ? 'Shows up tomorrow, when today is complete.' : 'No food logged this week.'}</p>}
      </div>
      <Bars days={week.days} target={input.settings.kcal_target} chosen={chosen.date} today={today} onPick={setPicked} />
      <div className="rounded-2xl bg-sunk px-3 py-2">
        <div className="flex items-baseline justify-between gap-3"><p className="font-medium">{chosen.date === today ? 'Today so far' : long(chosen.date)}</p><Link to={`/food?date=${chosen.date}`} className="inline-flex min-h-11 items-center font-semibold text-accent">Open</Link></div>
        {chosen.logged ? <Amounts kcal={chosen.kcal} protein={chosen.protein} /> : <p className="text-soft">No food logged.</p>}
        {chosen.logged && <p className="text-xs text-soft">{[chosen.partly < 1 && macroText(chosen.carbs, chosen.fat), chosen.target !== null && `Target ${whole(chosen.target)} kcal`].filter(Boolean).join('. ')}</p>}
        {did(chosen).map((t) => <p key={t} className="text-sm">{t}</p>)}
      </div>
      {active.length > 0 && (
        <div>
          <h3 className="font-semibold">What you did{week.workouts > 0 && `: ${count(week.workouts, 'workout')}, ${count(week.sets, 'set')}`}</h3>
          <ul className="mt-1 divide-y divide-line">{active.map((d) => <li key={d.date} className="flex gap-3 py-2"><span className="w-10 shrink-0 text-soft">{day(d.date, { weekday: 'short' })}</span><span className="min-w-0">{did(d).map((t) => <span key={t} className="block break-words">{t}</span>)}</span></li>)}</ul>
        </div>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">Show as a table</summary>
        <table className="w-full text-right font-num text-lg tabular-nums">
          <thead className="font-sans text-xs text-soft"><tr><th className="py-1 text-left font-medium">Day</th><th className="font-medium">kcal</th><th className="font-medium">Protein</th><th className="font-medium">Carbs</th><th className="font-medium">Fat</th></tr></thead>
          <tbody>{week.days.filter((d) => d.date <= today).map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1.5 text-left font-sans text-base">{day(d.date, { weekday: 'short' })}</td>{d.logged ? <><td>{whole(d.kcal)}</td><td>{whole(d.protein)}</td><td>{d.partly ? '' : whole(d.carbs)}</td><td>{d.partly ? '' : whole(d.fat)}</td></> : <td colSpan={4} className="font-sans text-sm text-soft">Nothing logged</td>}</tr>)}</tbody>
        </table>
      </details>
      <p className="text-xs text-soft">The line is your target of now. Bars that go over it on a day with sport or a long walk can be right, because that day had a higher target.</p>
    </Card>
  )
}
