import { today } from '@/lib/dates'
import { MUSCLE_TEXT } from '@/ui/kit'
import { headline, type Lift } from './data'
import { shortDate } from './scale'
import { Sparkline } from './TrendChart'
import { VerdictTag } from './Verdict'

export function LiftRow({ lift, onOpen }: { lift: Lift; onOpen: () => void }) {
  const { value, unit } = headline(lift)
  return (
    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left active:bg-sunk">
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-medium">{lift.exercise.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-sm text-soft"><VerdictTag kind={lift.verdict.kind} /><span className="whitespace-nowrap">last {shortDate(lift.lastDate, today())}</span></span>
      </span>
      <Sparkline points={lift.strength} colour={MUSCLE_TEXT[lift.exercise.muscle]} />
      <span className="min-w-14 shrink-0 text-right"><span className="font-num text-2xl font-semibold tabular-nums">{value}</span> <span className="text-sm text-soft">{unit}</span></span>
    </button>
  )
}
