import { useMemo, useState } from 'react'
import type { Equipment, PlanItem, SetRow, UserSettings } from '@/data/types'
import type { AiOutput } from '@/ai/contract'
import { applyChanges, checkChanges, trained, type PlanChange } from '@/rules/changes'
import { gymHas } from '@/rules/goal'
import { Button, Notice } from '@/ui/kit'
import { AiReply, AskBox } from './AskBox'
import { BeforeAfter } from './BeforeAfter'
import { ChangeRow } from './ChangeRow'
import { effectBetween } from './goalView'
import { planInput } from './planInput'
import { applyToPlan } from './store'
import { useAction } from './useAction'
import { useAsk } from './useAsk'

interface Props {
  planItems: PlanItem[]; equipment: Equipment[]; sets: SetRow[]; settings: UserSettings
  /** An answer the coach already gave, so there is nothing to ask here */
  start?: AiOutput<'plan'>
  onClose: () => void; onApplied: (count: number, undo: () => Promise<unknown>) => void
}

/** Ask for a change in words, look at each proposed change, and apply the ones you want. */
export function ChangeSheet({ planItems, equipment, sets, settings, start, onClose, onApplied }: Props) {
  const [text, setText] = useState('')
  const [answer, setAnswer] = useState<AiOutput<'plan'> | null>(start ?? null)
  const [off, setOff] = useState<ReadonlySet<number>>(new Set())
  const { busy, error, run } = useAction()
  const ai = useAsk('plan')
  const has = useMemo(() => gymHas(equipment), [equipment])

  const changes = answer?.changes ?? []
  const problems = checkChanges(changes, { planItems, equipment, settings }, off)
  const accepted = changes.filter((_, i) => !problems[i] && !off.has(i))
  const days = settings.training_days
  const ask = async () => {
    setAnswer(null); setOff(new Set())
    const reply = await ai.ask(planInput(text, { planItems, equipment, settings, sets }))
    if (reply) setAnswer(reply)
  }
  const edit = (i: number, c: PlanChange) => { if (answer) setAnswer({ ...answer, changes: changes.with(i, c) }) }
  const flip = (i: number, on: boolean) => { const next = new Set(off); if (on) next.delete(i); else next.add(i); setOff(next) }
  const apply = () => run(async () => { const undo = await applyToPlan(accepted); onApplied(accepted.length, undo) })

  return (
    <div className="space-y-5">
      {!start && <AskBox label="What do you want to change?" hint="The AI sees your plan, the exercises your gym allows and how your lifts are going. It does not see your name or body weight."
        placeholder="More side delts and less biceps" max={600} value={text} onChange={(t) => { ai.cancel(); setText(t) }}
        busy={ai.busy} error={ai.error} onAsk={() => void ask()} byHand={<Button className="w-full" onClick={onClose}>Edit a day by hand instead</Button>} />}
      {answer && (
        <>
          {!start && <AiReply text={answer.reply} />}
          {changes.length > 0 ? (
            <div>
              <h3 className="text-lg font-bold">Suggested changes</h3>
              <p className="text-soft">Untick what you do not want. Nothing changes until you apply it.</p>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {changes.map((c, i) => <ChangeRow key={i} change={c} planItems={planItems} trainingDays={days} has={has} problem={problems[i]} on={!off.has(i)} onSwitch={(on) => flip(i, on)} onEdit={(next) => edit(i, next)} />)}
              </ul>
            </div>
          ) : <p>No changes were suggested. Try asking in another way, or edit a day by hand.</p>}
          {accepted.length > 0 && <BeforeAfter {...effectBetween(trained(planItems, days), trained(applyChanges(planItems, accepted), days))} />}
          {error && <Notice tone="bad">{error}</Notice>}
          {changes.length > 0 && <Button look="main" className="w-full" disabled={busy || !accepted.length} onClick={() => void apply()}>{accepted.length ? `Apply ${accepted.length} ${accepted.length === 1 ? 'change' : 'changes'}` : 'Nothing to apply'}</Button>}
        </>
      )}
      <Button className="w-full" onClick={onClose}>{start ? 'No thanks' : 'Cancel'}</Button>
    </div>
  )
}
