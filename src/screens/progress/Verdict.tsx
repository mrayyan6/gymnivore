import { Hourglass, MoveRight, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import type { Verdict } from '@/rules/verdict'
import { cx } from '@/ui/kit'
import { VERDICT_LABEL } from './data'

type Kind = Verdict['kind']
const LOOK: Record<Kind, { icon: LucideIcon; colour: string }> = {
  improving: { icon: TrendingUp, colour: 'text-good' }, flat: { icon: MoveRight, colour: 'text-ink' }, dropping: { icon: TrendingDown, colour: 'text-bad' }, early: { icon: Hourglass, colour: 'text-soft' },
}
export function VerdictTag({ kind }: { kind: Kind }) {
  const { icon: Icon, colour } = LOOK[kind]
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap', colour)}><Icon aria-hidden size={16} className="shrink-0" />{VERDICT_LABEL[kind]}</span>
}
export function VerdictCounts({ counts }: { counts: Record<Kind, number> }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {(Object.keys(LOOK) as Kind[]).map((kind) => <li key={kind} className="flex items-baseline gap-2"><span className="min-w-6 font-num text-3xl leading-none font-semibold tabular-nums">{counts[kind]}</span><VerdictTag kind={kind} /></li>)}
    </ul>
  )
}
