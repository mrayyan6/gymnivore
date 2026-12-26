import { muscleLabel } from '@/data/exercises'
import { plate, Ring } from '@/ui/kit'
import type { MuscleWeek } from './data'

/** One ring for all sets of the week and one for each muscle */
export function WeekRings({ rows }: { rows: MuscleWeek[] }) {
  const done = rows.reduce((n, r) => n + r.done, 0), planned = rows.reduce((n, r) => n + r.planned, 0), left = Math.max(0, planned - done)
  return (
    <>
      <div className="mb-4 flex items-center gap-5">
        <Ring value={planned ? done / planned : 1} colour="var(--main)" size={128}>
          <span className="font-num text-5xl font-semibold tabular-nums">{done}</span><span className="text-xs text-soft">{planned ? `of ${planned} sets` : 'sets'}</span>
        </Ring>
        <p className="text-lg text-balance">{!planned ? 'Extra work this week. Nice.' : !left ? 'Every planned set is done. Great week.' : !done ? 'A fresh week. The first set is the hardest one.' : `${left} ${left === 1 ? 'set' : 'sets'} to go this week.`}</p>
      </div>
      <ul className="grid grid-cols-4 gap-2 max-[359px]:grid-cols-3">
        {rows.map(({ muscle, done: d, planned: p }) => (
          <li key={muscle} style={plate(muscle)} className="tint flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center">
            <Ring value={p ? d / p : 1} colour="var(--m)" size={58} width={12}><span className="font-num text-xl font-semibold tabular-nums">{d}</span></Ring>
            <span className="text-sm leading-tight font-medium">{muscleLabel(muscle)}<span className="block text-xs font-normal text-soft">{p ? `of ${p}` : 'extra'}</span></span>
          </li>
        ))}
      </ul>
    </>
  )
}
