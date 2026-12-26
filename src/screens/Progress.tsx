import { useMemo, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { formatDate, addDays, today } from '@/lib/dates'
import { useRows, useSettings } from '@/lib/useData'
import { Button, Card, MuscleTag, Page, Sheet } from '@/ui/kit'
import { BodyCard, WEIGHT_INPUT } from './progress/BodyCard'
import { buildLifts, countVerdicts, mondayOf, weekPerMuscle } from './progress/data'
import { LiftDetail } from './progress/LiftDetail'
import { LiftRow } from './progress/LiftRow'
import { WeekCard } from './progress/WeekCard'
import { LoadGuard } from './progress/LoadGuard'
import { VerdictCounts } from './progress/Verdict'
import { WeekRings } from './progress/WeekRings'
import { CoachButton } from './coach/Coach'
import { startsLater } from './day/model'

const Section = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="mb-8"><h2 className="text-xl font-bold">{title}</h2>{sub && <p className="text-soft">{sub}</p>}<div className="mt-3">{children}</div></section>
)
const goToBody = () => { const input = document.getElementById(WEIGHT_INPUT); input?.scrollIntoView({ block: 'center' }); input?.focus({ preventScroll: true }) }

export default function Progress() {
  return <Page title="Progress" glow="biceps" action={<Button onClick={goToBody}>Add body weight</Button>}><LoadGuard><Content /></LoadGuard></Page>
}

function Content() {
  const settings = useSettings(), sets = useRows('sets'), planItems = useRows('plan_items'), focuses = useRows('focuses'), logs = useRows('body_logs'), workouts = useRows('workouts'), entries = useRows('food_entries'), activities = useRows('activities')
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const date = today()
  const lifts = useMemo(() => sets && settings && buildLifts(sets, settings.priority_muscles), [sets, settings])
  const input = useMemo(() => settings && sets && logs && workouts && entries && activities && { settings, sets, bodyLogs: logs, workouts, entries, activities }, [settings, sets, logs, workouts, entries, activities])
  if (!settings || !sets || !planItems || !focuses || !logs || !workouts || !lifts || !input) return <p role="status" className="py-10 text-center text-soft">Loading your progress</p>

  const body = <Section title="Body weight and waist"><BodyCard logs={logs} goal={settings.goal_mode} /></Section>
  const yourWeek = <Section title="Your week"><WeekCard today={date} input={input} /></Section>
  if (settings.food_only) return <>{yourWeek}{body}</>
  const start = startsLater({ workouts, sets, settings }, date)
  const week = weekPerMuscle({ start, date, planItems, focuses, settings, sets, priority: settings.priority_muscles })
  const monday = mondayOf(date), short = (d: string) => formatDate(d, { day: 'numeric', month: 'short' })
  const open = lifts.all.find((l) => l.exercise.id === params.get('lift'))

  return (
    <>
      {yourWeek}
      {lifts.all.length > 0 && <Section title="How your lifts are going"><Card><VerdictCounts counts={countVerdicts(lifts.all)} /></Card></Section>}
      <div className="mb-8"><CoachButton /></div>
      <Section title="Sets this week" sub={`${short(monday)} to ${short(addDays(monday, 6))}. Sets that train the muscle directly.`}>
        {week.length ? <WeekRings rows={week} /> : <Card><p className="mb-3">{start ? `Your training starts on ${formatDate(start)}. Your rings fill up from then.` : 'No sets are planned this week.'}</p><Button onClick={() => void navigate('/plan')}>Open the plan</Button></Card>}
      </Section>
      <Section title="Lifts" sub={lifts.all.length ? 'Tap a lift for its chart and past sessions.' : undefined}>
        {!lifts.all.length && (
          <Card><p className="mb-3">Nothing to show yet. Log a workout, or bring in your FitNotes history.</p><div className="flex flex-wrap gap-2"><Button look="main" onClick={() => void navigate('/today')}>Go to today</Button><Button onClick={() => void navigate('/settings')}>Import from FitNotes</Button></div></Card>
        )}
        <div className="space-y-5">
          {lifts.groups.map((g) => (
            <div key={g.muscle}>
              <h3 className="mb-1.5 font-semibold"><MuscleTag muscle={g.muscle} /></h3>
              <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">{g.lifts.map((l) => <li key={l.exercise.id}><LiftRow lift={l} onOpen={() => setParams({ lift: l.exercise.id })} /></li>)}</ul>
            </div>
          ))}
        </div>
        {lifts.notShown.length > 0 && <p className="mt-3 text-sm text-soft">Not shown, because only stand in weights were logged: {lifts.notShown.join(', ')}.</p>}
      </Section>
      {body}
      <Sheet title={open?.exercise.name ?? ''} open={!!open} onClose={() => setParams({}, { replace: true })}>{open && <LiftDetail lift={open} />}</Sheet>
    </>
  )
}
