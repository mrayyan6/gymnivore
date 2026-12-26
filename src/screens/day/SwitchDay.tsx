import { Check } from 'lucide-react'
import { DAY_NAMES, WEEKDAYS } from '@/data/basePlan'
import type { PlanItem } from '@/data/types'
import { Button, Sheet } from '@/ui/kit'

interface Props {
  open: boolean; planItems: PlanItem[]; current: number | null; changed: boolean; hasLogs: boolean
  /** A plan weekday, 0 for rest, or null for the normal plan */
  onPick: (weekday: number | null) => void
  onClose: () => void
}
export function SwitchDay({ open, planItems, current, changed, hasLogs, onPick, onClose }: Props) {
  const days = WEEKDAYS.map((_, d) => d).filter((d) => d > 0 && planItems.some((p) => !p.deleted && p.weekday === d))
  const pick = (d: number | null) => { onPick(d); onClose() }
  const option = (d: number, name: string, from: string) => (
    <li key={d}><button type="button" aria-current={d === current} onClick={() => pick(d)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left active:bg-sunk">
      <span><span className="block font-medium">{name}</span><span className="text-sm text-soft">{from}</span></span>
      {d === current && <span className="inline-flex items-center gap-1 text-sm text-good"><Check size={18} aria-hidden />Chosen</span>}
    </button></li>
  )
  return (
    <Sheet title="Do a different day" open={open} onClose={onClose}>
      <p className="mb-2 text-soft">Only this date changes.{hasLogs && ' What you already logged stays.'}</p>
      <ul className="divide-y divide-line">
        {days.map((d) => option(d, DAY_NAMES[d], `Usually ${WEEKDAYS[d]}`))}
        {option(0, 'Rest day', 'No workout planned')}
      </ul>
      {changed && <Button className="mt-3 w-full" onClick={() => pick(null)}>Go back to the normal plan</Button>}
    </Sheet>
  )
}
