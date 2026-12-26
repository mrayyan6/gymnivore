import { useState, type ReactNode } from 'react'
import { Check, ChevronUp, Circle, Info, X } from 'lucide-react'
import type { SetRow } from '@/data/types'
import { formatDate } from '@/lib/dates'
import type { Parsed, ParsedSet } from '@/rules/parse'
import { Thumb } from '@/screens/guide/figure/Figure'
import { Button, cx, IconButton, plate } from '@/ui/kit'
import { ChangeSheet, SetSheet } from './ChangeSheet'
import { SayBox } from './SayBox'
import { doneValues, isDone, needsWeight, type Entry, type Slot } from './model'
import { deleteSet, editSet, logOne, logRemaining, logSets, setEffort, skipRemaining, type DayRef, type Undo } from './store'
import { amount, amountNote, count, rowText, setsText } from './text'

/** Runs a save, then offers Undo with this text. */
export type Run = (text: string, job: () => Promise<Undo | null | void>) => Promise<boolean>

interface Props { entry: Entry; /** The first exercise of today that is not finished */ next: boolean; dayRef: DayRef; when: 'past' | 'today' | 'future'; run: Run; onHowTo: (exerciseId: string) => void }

/** One line in the list. It opens into the full card. */
export function ExerciseRow({ onOpen, ...p }: Omit<Props, 'next' | 'run' | 'dayRef' | 'when'> & { onOpen: () => void }) {
  const { exercise: ex, target, slots } = p.entry
  const rows = slots.flatMap((s) => s.row ?? []), open = slots.length - rows.length, done = rows.filter(isDone)
  const finished = slots.length > 0 && open === 0
  const text = !rows.length ? count(slots.length, 'set') : !done.length ? 'Skipped' : `${open ? `${rows.length} of ${slots.length} sets, ` : ''}${setsText(ex, done)}`
  return (
    <button type="button" id={`exercise-${ex.id}`} onClick={onOpen} aria-expanded={false} style={plate(ex.muscle)}
      className="tint flex min-h-20 w-full scroll-mt-12 items-center gap-3 rounded-3xl py-2 pr-4 pl-2 text-left active:opacity-80">
      <Thumb exercise={ex} className="h-16 max-w-20 min-w-20" />
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-semibold">{ex.name}</span>
        <span className="block text-sm text-soft">{text}{p.entry.from === 'goal' && ', monthly goal'}</span>
      </span>
      {finished ? <span className="grid size-8 shrink-0 place-items-center rounded-full bg-(--f) text-white">{done.length ? <Check size={18} strokeWidth={3} aria-label="Done" /> : <X size={18} aria-hidden />}</span>
        : target && <span className="shrink-0 font-num text-2xl leading-none font-semibold text-(--m) tabular-nums">{amount(ex, target.weight_kg, target.reps)}</span>}
    </button>
  )
}

/** Everything about one exercise. The next one is a solid card in its muscle's colour. */
export function ExerciseCard({ entry, next, dayRef, when, run, onHowTo, onClose }: Props & { onClose?: () => void }) {
  const [change, setChange] = useState<{ start?: ParsedSet[] } | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const { exercise: ex, target, slots, last } = entry
  const name = ex.name.toLowerCase()
  const open = slots.filter((s) => !s.row).length
  const value = doneValues(entry)
  const chooseFirst = needsWeight(ex, value.weight)

  const saveAll = (sets: ParsedSet[]) => run(`Saved ${count(sets.length, 'set')} of ${name}.`, () => logSets(dayRef, entry, sets))
  const skip = () => run(`Skipped ${name}.`, () => skipRemaining(dayRef, entry))
  const useSaid = (said: Extract<Parsed, { type: 'sets' | 'skip' }>) => (said.type === 'skip' ? skip() : saveAll(said.sets))
  const tapSet = (s: Slot) => {
    if (s.row || chooseFirst) setSlot(s)
    else void run(`Saved 1 set of ${name}.`, () => logOne(dayRef, entry, s.no, value))
  }

  return (
    <>
      <article id={`exercise-${ex.id}`} style={plate(ex.muscle)} aria-label={ex.name} className={cx('relative scroll-mt-12 rounded-4xl p-4', next ? 'on-fill fill' : 'tint')}>
        {onClose && <IconButton label={`Close ${name}`} className="absolute top-2 right-2 z-10" onClick={onClose}><ChevronUp size={22} /></IconButton>}
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            {(next || entry.from === 'goal') && <p className="font-semibold text-soft">{[next && 'Next up', entry.from === 'goal' && 'Monthly goal'].filter(Boolean).join(', ')}</p>}
            <h3>
              <button type="button" onClick={() => onHowTo(ex.id)} className="inline-flex min-h-11 items-center gap-2 text-left text-2xl leading-tight font-bold">
                <span>{ex.name} <Info size={18} className="inline shrink-0 align-baseline" aria-hidden /></span><span className="sr-only">, how to do it</span>
              </button>
            </h3>
            {target && <Amount text={amount(ex, target.weight_kg, target.reps)} />}
            {target && <p className="mt-1 text-soft">{[entry.planned > 0 && count(entry.planned, 'set'), amountNote(ex, target.weight_kg)].filter(Boolean).join(', ')}</p>}
          </div>
          <button type="button" tabIndex={-1} aria-hidden onClick={() => onHowTo(ex.id)} className={cx('flex w-[42%] shrink-0 items-center justify-end', onClose && 'pt-9')}><Thumb exercise={ex} className="max-h-44" /></button>
        </div>
        {when !== 'future' && (
          <>
            <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2">
              {slots.map((s, i) => <li key={s.row?.id ?? `open${s.no}`}><SetButton entry={entry} slot={s} index={i + 1} value={value} onTap={() => tapSet(s)} /></li>)}
            </ul>
            {open > 0 && (chooseFirst
              ? <Button look="main" className="mt-3 min-h-14 w-full text-lg" onClick={() => setChange({})}>Choose a weight</Button>
              : <Button look="main" className="mt-3 min-h-14 w-full text-lg" onClick={() => void run(`Saved ${count(open, 'set')} of ${name}.`, () => logRemaining(dayRef, entry, value))}>
                  <Check size={20} aria-hidden />{open === slots.length ? `Done, all ${count(open, 'set')}` : `Done, last ${count(open, 'set')}`}
                </Button>)}
            <div className="mt-2 flex gap-2">
              {/* "Choose a weight" above opens the same sheet */}
              {!(open > 0 && chooseFirst) && <Button className="flex-auto" onClick={() => setChange({})}>Change numbers</Button>}
              {open > 0 && <Button className="flex-auto" onClick={() => void skip()}>{open === slots.length ? 'Skip' : 'Skip the rest'}</Button>}
            </div>
          </>
        )}
        {target && <p className="mt-3">{target.reason}</p>}
        {last && target && <p className="mt-1 text-sm text-soft">Last time, {formatDate(last.date, { day: 'numeric', month: 'short' })}: <span className="tabular-nums">{setsText(ex, last.sets)}</span></p>}
        {!target && ex.load === 'per hand' && <p className="text-sm text-soft">Weights are per hand.</p>}
        {when !== 'future' && open > 0 && <SayBox entry={entry} onSave={useSaid} onSteppers={(start) => setChange({ start })} />}
      </article>
      {/* Outside the card, so the sheets keep their normal colours */}
      <ChangeSheet entry={entry} start={change?.start} open={change !== null} onClose={() => setChange(null)} onSave={saveAll} />
      <SetSheet entry={entry} slot={slot} onClose={() => setSlot(null)}
        onSave={(v) => run('Saved 1 set.', () => (slot?.row ? editSet(dayRef, entry, slot.row, v) : logOne(dayRef, entry, slot?.no ?? 1, v)))}
        onDelete={(row) => run('Deleted 1 set.', () => deleteSet(dayRef, row))} />
    </>
  )
}

/** Breaks only before the "x", so 40 kg stays together on a narrow phone */
const Amount = ({ text }: { text: string }) => { const [weight, reps] = text.split(' x '); return <p className="flex flex-wrap gap-x-2 font-num text-[clamp(2.4rem,11vw,3rem)] leading-none font-semibold tabular-nums"><span className="whitespace-nowrap">{weight}</span>{reps && <> <span className="whitespace-nowrap">x {reps}</span></>}</p> }

function SetButton({ entry: { exercise: ex }, slot: { row }, index, value, onTap }: { entry: Entry; slot: Slot; index: number; value: ParsedSet; onTap: () => void }) {
  const [icon, state]: [ReactNode, string] = !row ? [<Circle size={18} />, 'not done yet']
    : row.status === 'skipped' ? [<X size={18} />, 'skipped']
      : [<Check size={18} strokeWidth={3} />, row.status === 'changed' ? 'changed' : 'done']
  const plan = row?.status === 'changed' && row.planned_reps != null ? `Planned ${amount(ex, row.planned_weight_kg, row.planned_reps)}` : null
  return (
    <button type="button" onClick={onTap} className={cx('flex h-full min-h-14 w-full flex-col justify-center rounded-2xl border px-2.5 py-1.5 text-left active:opacity-80', row && isDone(row) ? 'border-transparent bg-(--f) text-white in-[.on-fill]:bg-white in-[.on-fill]:text-(--f)' : 'border-ink/30')}>
      <span className="flex w-full items-center justify-between gap-1 text-sm"><span>Set {index}</span><span aria-hidden>{icon}</span></span>
      <span className="font-num text-[1.05rem] leading-tight font-semibold tabular-nums">{row ? rowText(ex, row) : amount(ex, value.weight, value.reps)}</span>
      {plan && <span className="text-xs">{plan}</span>}
      <span className="sr-only">, {state}. {row ? 'Tap to edit' : 'Tap to mark done'}</span>
    </button>
  )
}

/** Asked once, right after the last set of an exercise. The answer sets the next weight. */
export function EffortQuestion({ entry, row, run }: { entry: Entry; row: SetRow; run: Run }) {
  const timed = entry.exercise.kind === 'time'
  const answers: { effort: 0 | 1 | 2; text: string }[] = timed ? [{ effort: 0, text: 'No' }, { effort: 1, text: 'A little' }, { effort: 2, text: 'A lot' }] : [{ effort: 0, text: 'No' }, { effort: 1, text: '1 to 2' }, { effort: 2, text: '3 or more' }]
  return (
    <fieldset className="tint rounded-3xl p-4" style={plate(entry.exercise.muscle)}>
      <legend className="float-left mb-2 w-full"><span className="font-semibold">{entry.exercise.name} is done.</span> {timed ? 'Could you hold longer?' : 'Could you do more reps?'} <span className="text-soft">Optional</span></legend>
      <div className="clear-both grid grid-cols-3 gap-2">
        {answers.map(({ effort, text }) => (
          <Button key={effort} look={row.effort === effort ? 'main' : 'plain'} className="px-1 whitespace-nowrap" aria-pressed={row.effort === effort}
            onClick={() => void run('', async () => { await setEffort(row, row.effort === effort ? null : effort) })}>{text}</Button>
        ))}
      </div>
    </fieldset>
  )
}
