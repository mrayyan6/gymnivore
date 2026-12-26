import { useState } from 'react'
import { WEEKDAYS } from '@/data/basePlan'
import { exercise, muscleLabel } from '@/data/exercises'
import type { Equipment, Focus, PlanItem, SetRow, UserSettings } from '@/data/types'
import { monthOf, today } from '@/lib/dates'
import { change } from '@/lib/db'
import { addedIn, checkGoal, cutsIn, describeCuts } from '@/rules/goal'
import { Button, Card, Notice, Sheet } from '@/ui/kit'
import { setsText } from './edit'
import { GoalSheet } from './GoalSheet'
import { activeIn, goalMonths, monthName } from './goalView'
import { useAction } from './useAction'

export interface GoalData { planItems: PlanItem[]; equipment: Equipment[]; focuses: Focus[]; sets: SetRow[]; settings: UserSettings }

export function GoalSection(data: GoalData) {
  const [open, setOpen] = useState(false)
  const [ending, setEnding] = useState<Focus | null>(null)
  const { busy, error, run } = useAction()
  const months = goalMonths(data.settings)
  const goals = [...new Set([monthOf(today()), ...months])].flatMap((m) => activeIn(data.focuses, m).slice(0, 1))
  const end = async (goal: Focus) => { if (await run(() => change('focuses', goal.id, { status: 'cancelled' }))) setEnding(null) }

  return (
    <section aria-labelledby="goal-title" className="space-y-3">
      <h2 id="goal-title" className="text-xl font-bold">Monthly goal</h2>
      {goals.map((goal) => {
        const problems = checkGoal(goal.changes, { muscles: goal.muscles, planItems: data.planItems, equipment: data.equipment, settings: data.settings })
        return (
          <Card key={goal.id}>
            <h3 className="text-lg font-bold">{monthName(goal.month)}: {goal.muscles.map(muscleLabel).join(' and ').toLowerCase()}</h3>
            <ul className="mt-2 space-y-1">
              {addedIn(goal.changes).map((c) => (
                <li key={`${c.weekday}${c.exercise_id}`} className="flex items-baseline justify-between gap-3">
                  <span>{WEEKDAYS[c.weekday]}: {exercise(c.exercise_id).name}</span><span className="shrink-0 font-num text-lg tabular-nums">{setsText(c)}</span>
                </li>
              ))}
            </ul>
            {cutsIn(goal.changes).length > 0 && <p className="mt-2">1 set less of {describeCuts(goal.changes)}, to make room.</p>}
            {goal.request_text && <p className="mt-2 break-words text-soft">You asked for: {goal.request_text}</p>}
            <p className="mt-2 text-soft">Your normal plan returns when the month ends.</p>
            {problems.length > 0 && <div className="mt-3"><Notice tone="warn">Your plan, days or gym changed since you set this goal. {problems.join(' ')}</Notice></div>}
            <Button className="mt-4 w-full" onClick={() => setEnding(goal)}>End this goal</Button>
          </Card>
        )
      })}
      {!goals.length && <p className="text-soft">No goal is set. Say what you want or pick 1 or 2 muscles, and the app adds a little extra work for a month. Your normal plan stays.</p>}
      <Button look={goals.length ? 'plain' : 'main'} className="w-full" onClick={() => setOpen(true)}>{goals.length ? 'Set another goal' : 'Set a monthly goal'}</Button>
      <Sheet title="Monthly goal" open={open} onClose={() => setOpen(false)}><GoalSheet {...data} months={months} onClose={() => setOpen(false)} /></Sheet>
      <Sheet title="End this goal?" open={ending != null} onClose={() => setEnding(null)}>
        {ending && (
          <div className="space-y-3">
            <p>The extra exercises for {monthName(ending.month)} leave your plan. Sets you already logged stay in your history.</p>
            {error && <Notice tone="bad">{error}</Notice>}
            <Button look="danger" className="w-full" disabled={busy} onClick={() => void end(ending)}>End the goal</Button>
            <Button className="w-full" onClick={() => setEnding(null)}>Keep it</Button>
          </div>
        )}
      </Sheet>
    </section>
  )
}
