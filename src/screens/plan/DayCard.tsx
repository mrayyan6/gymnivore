import { DAY_NAMES, WEEKDAYS } from '@/data/basePlan'
import { exercise, muscleLabel, type Exercise } from '@/data/exercises'
import type { PlanItem } from '@/data/types'
import { MAX_MINUTES, minutesFor } from '@/rules/goal'
import { Thumb } from '@/screens/guide/figure/Figure'
import { Button, Card, plate } from '@/ui/kit'
import { setsText } from './edit'

export function DayCard({ weekday, day, on, has, onEdit }: { weekday: number; day: PlanItem[]; on: boolean; has: (e: Exercise) => boolean; onEdit: () => void }) {
  const minutes = minutesFor(day)
  const sets = day.reduce((n, p) => n + p.sets, 0)
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-2xl font-bold">{WEEKDAYS[weekday]}</h3>
          {day.length > 0 && <p className="text-soft">{DAY_NAMES[weekday]}</p>}
        </div>
        {day.length > 0 && <p className="shrink-0 font-num text-lg font-semibold tabular-nums">{sets} sets, {minutes} min</p>}
      </div>
      {!on && <p className={day.length ? 'mt-1 text-warn' : 'mt-1 text-soft'}>{day.length ? 'Day off, so this is skipped.' : 'Day off.'}</p>}
      {on && minutes > MAX_MINUTES && <p className="mt-1 text-warn">This is over your {MAX_MINUTES} minutes.</p>}
      {day.length ? (
        <ul className="mt-3 space-y-2">
          {day.map((item) => {
            const e = exercise(item.exercise_id)
            return (
              <li key={item.id} style={plate(e.muscle)} className="tint flex items-center gap-3 rounded-2xl py-1.5 pr-3 pl-1.5">
                <Thumb exercise={e} className="h-11 max-w-14 min-w-14" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-medium">{e.name}</span>
                  <span className="text-sm text-soft">{muscleLabel(e.muscle)}</span>
                  {!has(e) && <span className="block text-sm text-warn">Not in your gym list</span>}
                </span>
                <span className="shrink-0 font-num text-xl font-semibold text-(--m) tabular-nums">{setsText(item)}</span>
              </li>
            )
          })}
        </ul>
      ) : <p className="mt-2 text-soft">Nothing is planned.</p>}
      <Button className="mt-4 w-full" onClick={onEdit}>{day.length ? `Edit ${WEEKDAYS[weekday]}` : `Plan ${WEEKDAYS[weekday]}`}</Button>
    </Card>
  )
}
