import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { WEEKDAYS } from '@/data/basePlan'
import { exercise, type Exercise } from '@/data/exercises'
import type { PlanItem } from '@/data/types'
import { change, remove, save } from '@/lib/db'
import { Button, IconButton, MuscleTag, Notice, Sheet, Stepper } from '@/ui/kit'
import { added, moved, setsText, swapped, validNumbers, type Numbers } from './edit'
import { ExercisePicker } from './ExercisePicker'
import { useAction } from './useAction'

type View = { type: 'list' } | { type: 'add' } | { type: 'swap'; item: PlanItem }

export function DayEditor({ weekday, day, has, onClose }: { weekday: number | null; day: PlanItem[]; has: (e: Exercise) => boolean; onClose: () => void }) {
  return (
    <Sheet title={weekday ? `Edit ${WEEKDAYS[weekday]}` : ''} open={weekday != null} onClose={onClose}>
      {weekday != null && <Editor key={weekday} weekday={weekday} day={day} has={has} onClose={onClose} />}
    </Sheet>
  )
}

function Editor({ weekday, day, has, onClose }: { weekday: number; day: PlanItem[]; has: (e: Exercise) => boolean; onClose: () => void }) {
  const [view, setView] = useState<View>({ type: 'list' })
  const [openId, setOpenId] = useState<string | null>(null)
  const [removed, setRemoved] = useState<PlanItem | null>(null)
  const { busy, error, run } = useAction()
  const toList = () => setView({ type: 'list' })
  const add = async (e: Exercise) => { if (await run(() => save('plan_items', added(day, e, weekday)))) toList() }
  const swap = async (item: PlanItem, e: Exercise) => { if (await run(() => change('plan_items', item.id, swapped(item, e)))) toList() }
  const drop = async (item: PlanItem) => { if (await run(() => remove('plan_items', item.id))) setRemoved(item) }
  const undo = async (item: PlanItem) => { if (await run(() => change('plan_items', item.id, { deleted: false }))) setRemoved(null) }

  return (
    <div className="space-y-4">
      {error && <Notice tone="bad">{error}</Notice>}
      {view.type === 'add' && (
        <>
          <ExercisePicker day={day} has={has} busy={busy} onPick={(e) => void add(e)} />
          <Button className="w-full" onClick={toList}>Back to the day</Button>
        </>
      )}
      {view.type === 'swap' && (
        <>
          <p>Swap <strong>{exercise(view.item.exercise_id).name}</strong> for:</p>
          <ExercisePicker fixed={exercise(view.item.exercise_id).muscle} day={day} has={has} busy={busy} onPick={(e) => void swap(view.item, e)} />
          <Button className="w-full" onClick={toList}>Keep {exercise(view.item.exercise_id).name}</Button>
        </>
      )}
      {view.type === 'list' && (
        <>
          {day.length ? (
            <ol className="divide-y divide-line border-y border-line">
              {day.map((item, i) => (
                <li key={item.id} className="py-2">
                  <div className="flex items-center gap-1">
                    <button type="button" aria-expanded={openId === item.id} onClick={() => setOpenId(openId === item.id ? null : item.id)} className="min-h-12 min-w-0 flex-1 text-left">
                      <span className="block font-medium">{exercise(item.exercise_id).name}</span>
                      <span className="font-num text-lg tabular-nums">{setsText(item)}</span>
                    </button>
                    <IconButton label={`Move ${exercise(item.exercise_id).name} up`} disabled={busy || i === 0} onClick={() => void run(() => save('plan_items', moved(day, item.id, -1)))}><ArrowUp size={20} /></IconButton>
                    <IconButton label={`Move ${exercise(item.exercise_id).name} down`} disabled={busy || i === day.length - 1} onClick={() => void run(() => save('plan_items', moved(day, item.id, 1)))}><ArrowDown size={20} /></IconButton>
                  </div>
                  {openId === item.id && (
                    <ItemForm item={item} busy={busy} onSwap={() => setView({ type: 'swap', item })} onRemove={() => void drop(item)}
                      onSave={(n) => void run(() => change('plan_items', item.id, n)).then((ok) => { if (ok) setOpenId(null) })} />
                  )}
                </li>
              ))}
            </ol>
          ) : <p className="text-soft">Nothing is planned for this day. Add an exercise to start.</p>}
          {day.length > 0 && !openId && <p className="text-sm text-soft">Tap an exercise to change, swap or remove it.</p>}
          {removed && !day.some((p) => p.exercise_id === removed.exercise_id) && <div className="flex items-center justify-between gap-2 rounded-2xl bg-sunk py-1 pr-1 pl-3"><span>{exercise(removed.exercise_id).name} was removed.</span><Button look="quiet" disabled={busy} onClick={() => void undo(removed)}>Undo</Button></div>}
          <Button className="w-full" onClick={() => setView({ type: 'add' })}><Plus size={18} />Add an exercise</Button>
          <Button className="w-full" look="main" onClick={onClose}>Done</Button>
        </>
      )}
    </div>
  )
}

function ItemForm({ item, busy, onSave, onSwap, onRemove }: { item: PlanItem; busy: boolean; onSave: (n: Numbers) => void; onSwap: () => void; onRemove: () => void }) {
  const e = exercise(item.exercise_id)
  const [n, setN] = useState<Numbers>({ sets: item.sets, rep_min: item.rep_min, rep_max: item.rep_max })
  const set = (key: keyof Numbers) => (value: number) => setN((old) => ({ ...old, [key]: Math.round(value) }))
  const unit = e.kind === 'time' ? 'seconds' : 'reps'
  const step = e.kind === 'time' ? 5 : 1
  const ok = validNumbers(n)
  return (
    <div className="space-y-3 pt-1 pb-2">
      <MuscleTag muscle={e.muscle} />
      <Stepper label="Sets" value={n.sets} min={1} max={10} onChange={set('sets')} />
      <div className="grid grid-cols-2 gap-3">
        <Stepper label={`Lowest ${unit}`} value={n.rep_min} min={1} max={600} step={step} onChange={set('rep_min')} />
        <Stepper label={`Highest ${unit}`} value={n.rep_max} min={1} max={600} step={step} onChange={set('rep_max')} />
      </div>
      {!ok && <p role="alert" className="text-bad">The highest number must not be below the lowest.</p>}
      <Button className="w-full" look="main" disabled={busy || !ok} onClick={() => onSave(n)}>Save numbers</Button>
      <div className="grid grid-cols-2 gap-3">
        <Button disabled={busy} onClick={onSwap}>Swap</Button>
        <Button look="danger" disabled={busy} onClick={onRemove}>Remove</Button>
      </div>
    </div>
  )
}
