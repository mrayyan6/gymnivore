import type { ReactNode } from 'react'
import { WEEKDAYS } from '@/data/basePlan'
import { MuscleTag } from '@/ui/kit'
import type { Effect } from './goalView'

export function BeforeAfter({ muscles, days, week }: Effect) {
  const row = (key: string, name: ReactNode, before: number, after: number, unit = '') => (
    <tr key={key} className="border-t border-line">
      <th scope="row" className="py-2 text-left font-medium">{name}</th>
      <td className="py-2 text-right font-num text-lg text-soft tabular-nums">{before}{unit}</td>
      <td className="py-2 text-right font-num text-xl font-semibold tabular-nums">{after}{unit}</td>
    </tr>
  )
  return (
    <table className="w-full">
      <thead><tr className="text-sm text-soft"><th scope="col" className="pb-1 text-left font-normal">Each week</th><th scope="col" className="pb-1 text-right font-normal">Before</th><th scope="col" className="pb-1 text-right font-normal">After</th></tr></thead>
      <tbody>
        {muscles.map((m) => row(m.muscle, <span className="flex items-center gap-1.5"><MuscleTag muscle={m.muscle} /> sets</span>, m.before, m.after))}
        {days.map((d) => row(String(d.weekday), `${WEEKDAYS[d.weekday]} time`, d.before, d.after, ' min'))}
        {row('week', 'All sets', week.before, week.after)}
      </tbody>
    </table>
  )
}
