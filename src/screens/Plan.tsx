import { useMemo, useState } from 'react'
import { WEEKDAYS } from '@/data/basePlan'
import { MUSCLES } from '@/data/exercises'
import type { PlanItem, UserSettings } from '@/data/types'
import { updateSettings, useRows, useSettings } from '@/lib/useData'
import { CoachButton } from '@/screens/coach/Coach'
import { gymHas, minutesFor } from '@/rules/goal'
import { setsPerMuscle } from '@/rules/plan'
import { UndoBar, useUndo } from '@/screens/food/parts'
import { ChangeSheet } from '@/screens/plan/ChangeSheet'
import { DayCard } from '@/screens/plan/DayCard'
import { DayEditor } from '@/screens/plan/DayEditor'
import { dayItems, hoursText, listText } from '@/screens/plan/edit'
import { GoalSection } from '@/screens/plan/GoalSection'
import { useAction } from '@/screens/plan/useAction'
import { Button, cx, Notice, Page, plate, Sheet } from '@/ui/kit'

const WEEK = [1, 2, 3, 4, 5, 6, 7]

export default function Plan() {
  const planItems = useRows('plan_items'), equipment = useRows('equipment'), focuses = useRows('focuses'), sets = useRows('sets')
  const settings = useSettings()
  const [editing, setEditing] = useState<number | null>(null)
  const [asking, setAsking] = useState(false)
  const undo = useUndo()
  const has = useMemo(() => gymHas(equipment ?? []), [equipment])
  if (!planItems || !equipment || !focuses || !sets || !settings) return <Page title="Plan">{null}</Page>
  const isOn = (d: number) => settings.training_days.includes(d)

  return (
    <Page title="Plan" glow="triceps" sub="Your normal week, and one goal a month.">
      <div className="space-y-8">
        <WeekSummary items={planItems.filter((p) => isOn(p.weekday))} />
        <CoachButton />
        <GoalSection planItems={planItems} equipment={equipment} focuses={focuses} sets={sets} settings={settings} />
        <TrainingDays days={settings.training_days} planItems={planItems} />
        <section aria-labelledby="week-title" className="space-y-3">
          <h2 id="week-title" className="text-xl font-bold">Your week</h2>
          <Button className="w-full" onClick={() => setAsking(true)}>Ask for a change to my normal plan</Button>
          {WEEK.map((d) => <DayCard key={d} weekday={d} day={dayItems(planItems, d)} on={isOn(d)} has={has} onEdit={() => setEditing(d)} />)}
        </section>
      </div>
      <DayEditor weekday={editing} day={editing ? dayItems(planItems, editing) : []} has={has} onClose={() => setEditing(null)} />
      <Sheet title="Change my normal plan" open={asking} onClose={() => setAsking(false)}>
        <ChangeSheet planItems={planItems} equipment={equipment} sets={sets} settings={settings} onClose={() => setAsking(false)}
          onApplied={(count, back) => { setAsking(false); undo.show({ text: `${count} ${count === 1 ? 'change' : 'changes'} saved in your plan`, undo: back }) }} />
      </Sheet>
      <UndoBar undo={undo} floating />
    </Page>
  )
}

function WeekSummary({ items }: { items: PlanItem[] }) {
  if (!items.length) return <Notice>Your week is empty. Turn on a training day or add exercises to a day below.</Notice>
  const perMuscle = setsPerMuscle(items, true)
  const minutes = WEEK.reduce((n, d) => n + minutesFor(items.filter((p) => p.weekday === d)), 0)
  return (
    <section aria-label="Week in numbers">
      <p className="flex flex-wrap items-baseline gap-x-6">
        <span><span className="font-num text-6xl leading-none font-semibold tabular-nums">{items.reduce((n, p) => n + p.sets, 0)}</span> sets a week</span>
        <span>about <span className="font-num text-2xl font-semibold tabular-nums">{hoursText(minutes)}</span></span>
      </p>
      <h2 className="mt-4 mb-2 text-soft">Sets for each muscle</h2>
      <ul className="grid grid-cols-4 gap-2 max-[359px]:grid-cols-3">
        {MUSCLES.map((m) => (
          <li key={m.id} style={plate(m.id)} className="tint rounded-2xl p-3"><span className="block font-num text-3xl leading-none font-semibold text-(--m) tabular-nums">{perMuscle[m.id]}</span><span className="text-sm">{m.label}</span></li>
        ))}
      </ul>
    </section>
  )
}

function TrainingDays({ days, planItems }: { days: UserSettings['training_days']; planItems: PlanItem[] }) {
  const { busy, error, run } = useAction()
  const toggle = (d: number) => void run(() => updateSettings({ training_days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b) }))
  const skipped = WEEK.filter((d) => !days.includes(d) && dayItems(planItems, d).length > 0).map((d) => WEEKDAYS[d])
  return (
    <section aria-labelledby="days-title" className="space-y-3">
      <div>
        <h2 id="days-title" className="text-xl font-bold">Training days</h2>
        <p className="text-soft">Tap a day to switch it on or off for every week.</p>
      </div>
      <div className="flex overflow-hidden rounded-2xl border border-line">
        {WEEK.map((d) => {
          const on = days.includes(d)
          return <button key={d} type="button" aria-label={WEEKDAYS[d]} aria-pressed={on} disabled={busy} onClick={() => toggle(d)} className={cx('min-h-12 flex-1 border-l border-line font-medium first:border-l-0 focus-visible:-outline-offset-2', on ? 'bg-main text-on-main' : 'bg-card text-soft')}>{WEEKDAYS[d].slice(0, 3)}</button>
        })}
      </div>
      {skipped.length > 0 && <Notice>{listText(skipped)} {skipped.length > 1 ? 'are' : 'is'} off, so the exercises planned there are skipped.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
    </section>
  )
}
