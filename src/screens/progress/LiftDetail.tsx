import { useState } from 'react'
import type { Exercise } from '@/data/exercises'
import { today } from '@/lib/dates'
import { Button, MUSCLE_TEXT, MuscleTag } from '@/ui/kit'
import { Choice } from './Choice'
import { describeSets, splitAtBreaks, verdictReason, type Lift } from './data'
import { shortDate } from './scale'
import { TrendChart } from './TrendChart'
import { VerdictTag } from './Verdict'

const STRENGTH: Record<Exercise['kind'], { label: string; unit: string; note: string }> = {
  weight: { label: 'Best set strength', unit: 'kg', note: 'An estimate of the most you could lift once, from your best set. More weight or more reps both raise it.' },
  bodyweight: { label: 'Best set strength', unit: 'points', note: 'A score from your best set. More reps or more added weight both raise it.' },
  time: { label: 'Longest hold', unit: 'seconds', note: 'Your longest set of the day.' },
}
const FIRST = 8

export function LiftDetail({ lift }: { lift: Lift }) {
  const { exercise: e, sessions, strength, working } = lift
  const [view, setView] = useState<'strength' | 'working'>('strength')
  const [all, setAll] = useState(false)
  const info = STRENGTH[e.kind], now = today(), breaks = splitAtBreaks(strength).length - 1
  const shown = view === 'working' && working ? { points: working, label: 'Working weight', unit: 'kg' } : { points: strength, label: info.label, unit: info.unit }
  const note = view === 'working' ? 'The heaviest weight you used for at least 2 sets that day.' : info.note
  const rows = sessions.map((s, i) => ({ ...s, strength: strength[i].value })).reverse()

  return (
    <>
      <p className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1"><VerdictTag kind={lift.verdict.kind} /><MuscleTag muscle={e.muscle} />{e.load === 'per hand' && <span className="text-sm text-soft">Weight in each hand</span>}</p>
      <p className="mb-4">{verdictReason(lift)} <span className="text-soft">Last trained {shortDate(lift.lastDate, now)}.</span></p>
      {working && <Choice label="What to show" value={view} onChange={setView} options={[{ id: 'strength', label: 'Strength' }, { id: 'working', label: 'Working weight' }]} />}
      <TrendChart key={view} {...shown} colour={MUSCLE_TEXT[e.muscle]} minSpan={Math.max(...shown.points.map((p) => p.value)) * 0.15 || 1} />
      <p className="mt-2 text-sm text-soft">{note}{breaks > 0 && ' Gaps in the line are breaks of more than 28 days.'}</p>
      <h3 className="mt-6 mb-1 text-lg font-bold">Last sessions</h3>
      <table className="w-full text-left">
        <thead className="text-sm text-soft"><tr><th className="py-1 pr-3 font-medium">Date</th><th className="py-1 pr-3 font-medium">Sets</th><th className="py-1 text-right font-medium">{e.kind === 'time' ? 'Longest' : 'Strength'}</th></tr></thead>
        <tbody className="font-num text-lg tabular-nums">
          {rows.slice(0, all ? undefined : FIRST).map((s) => (
            <tr key={s.date} className="border-t border-line align-top"><td className="py-2 pr-3 whitespace-nowrap">{shortDate(s.date, now)}</td><td className="py-2 pr-3">{describeSets(s.sets, e.kind)}</td><td className="py-2 text-right">{s.strength}</td></tr>
          ))}
        </tbody>
      </table>
      {!all && rows.length > FIRST && <Button look="quiet" className="mt-1 w-full" onClick={() => setAll(true)}>Show all {rows.length} sessions</Button>}
    </>
  )
}
