import { useEffect, useRef, useState, type Ref } from 'react'
import { Send, Sparkles } from 'lucide-react'
import type { AiOutput } from '@/ai/contract'
import { today } from '@/lib/dates'
import { useRows, useSettings } from '@/lib/useData'
import { startsLater } from '@/screens/day/model'
import { UndoBar, useUndo } from '@/screens/food/parts'
import { ChangeSheet } from '@/screens/plan/ChangeSheet'
import { GoalSheet } from '@/screens/plan/GoalSheet'
import { goalMonths } from '@/screens/plan/goalView'
import { coachInput, type CoachData, type Said } from '@/screens/plan/planInput'
import { useAsk } from '@/screens/plan/useAsk'
import type { Equipment } from '@/data/types'
import { Button, cx, IconButton, Notice, Sheet } from '@/ui/kit'

const MAX = 600
type Answer = AiOutput<'coach'>
/** The talk lasts until the app is closed. It is never stored. */
let talk: Said[] = []
let latest: { ask: string; answer: Answer } | null = null

export function CoachButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const undo = useUndo()
  return (
    <>
      <Button className={cx('min-h-14 w-full text-lg', className)} onClick={() => setOpen(true)}><Sparkles size={20} aria-hidden className="text-accent" />Ask your coach</Button>
      <Sheet title="Your coach" open={open} onClose={() => setOpen(false)}><Talk onSaved={(text, back) => { setOpen(false); undo.show({ text, undo: back }) }} onClose={() => setOpen(false)} /></Sheet>
      <UndoBar undo={undo} floating />
    </>
  )
}

function Talk(p: { onSaved: (text: string, undo: () => Promise<unknown>) => void; onClose: () => void }) {
  const settings = useSettings(), planItems = useRows('plan_items'), equipment = useRows('equipment'), focuses = useRows('focuses'), workouts = useRows('workouts'), sets = useRows('sets')
  if (!settings || !planItems || !equipment || !focuses || !workouts || !sets) return <p className="py-6 text-soft">Loading</p>
  return <Chat data={{ date: today(), settings, planItems, equipment, focuses, workouts, sets }} {...p} />
}

/** Questions that make sense right now */
function ideas({ sets, workouts, settings, date }: CoachData): string[] {
  const waits = startsLater({ sets, workouts, settings }, date)
  return [waits ? 'What does my first week look like?' : sets.length ? 'How is my progress?' : 'What should I focus on first?', 'More abs this month', 'More side delts and less biceps', 'I only have 45 minutes on Friday']
}

function Chat({ data, onSaved, onClose }: { data: CoachData & { equipment: Equipment[] }; onSaved: (text: string, undo: () => Promise<unknown>) => void; onClose: () => void }) {
  const [said, setSaid] = useState(talk)
  const [last, setLast] = useState(latest)
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const ai = useAsk('coach')
  const newest = useRef<HTMLLIElement>(null)
  // Shows the start of the newest message. A suggestion below it can be long.
  useEffect(() => { newest.current?.scrollIntoView({ block: 'start' }) }, [said, asked])

  const send = async (words: string) => {
    const ask = words.trim()
    if (!ask || ai.busy) return
    setText(''); setAsked(ask); setLast(null); latest = null
    const answer = await ai.ask(coachInput(ask, said, data))
    if (!answer) return
    talk = [...said, { who: 'me' as const, text: ask }, { who: 'coach' as const, text: answer.reply }].slice(-20)
    latest = { ask, answer }
    setSaid(talk); setLast(latest); setAsked('')
  }
  const settled = () => { latest = null; setLast(null) }
  const { planItems, equipment, focuses, sets, settings } = data

  return (
    <div className="space-y-4">
      {!said.length && !asked && (
        <>
          <p>Ask about your progress, set a goal for the month, or change your plan. Use your own words.</p>
          <ul className="flex flex-wrap gap-2">{ideas(data).map((q) => <li key={q}><Button onClick={() => void send(q)}>{q}</Button></li>)}</ul>
        </>
      )}
      <ol aria-label="Your talk with the coach" className="space-y-3">
        {said.map((s, i) => <Bubble key={i} {...s} ref={i === said.length - 1 && !asked ? newest : undefined} />)}
        {asked && <Bubble who="me" text={asked} ref={newest} />}
      </ol>
      <p role="status" className={ai.busy ? 'text-soft' : 'sr-only'}>{ai.busy && 'Your coach is thinking. This can take up to a minute.'}</p>
      {ai.error && <Notice tone="bad">{ai.error}</Notice>}
      {ai.error && asked && <Button className="w-full" onClick={() => void send(asked)}>Ask again</Button>}

      {last?.answer.kind === 'goal' && last.answer.muscles.length > 0 && (
        <section aria-label="Suggested goal" className="border-t border-line pt-4">
          <GoalSheet key={said.length} planItems={planItems} equipment={equipment} focuses={focuses} sets={sets} settings={settings} months={goalMonths(settings)} start={{ request: last.ask.slice(0, 500), answer: last.answer }} onClose={() => { settled(); onClose() }} />
        </section>
      )}
      {last?.answer.kind === 'plan' && last.answer.changes.length > 0 && (
        <section aria-label="Suggested changes" className="border-t border-line pt-4">
          <ChangeSheet key={said.length} planItems={planItems} equipment={equipment} sets={sets} settings={settings} start={last.answer} onClose={settled}
            onApplied={(n, undo) => { settled(); onSaved(`${n} ${n === 1 ? 'change' : 'changes'} saved in your plan`, undo) }} />
        </section>
      )}

      <form className="sticky bottom-0 -mx-4 flex items-end gap-2 border-t border-line bg-card px-4 pt-3 pb-1" onSubmit={(e) => { e.preventDefault(); void send(text) }}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Message to your coach</span>
          <textarea rows={2} maxLength={MAX} value={text} placeholder="I want bigger arms this month" enterKeyHint="send" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text) } }}
            className="block w-full resize-none rounded-2xl border border-line bg-bg px-3 py-2 text-ink placeholder:text-soft" />
        </label>
        <IconButton label="Send" type="submit" disabled={!text.trim() || ai.busy} className="size-14 bg-main text-on-main"><Send size={20} /></IconButton>
      </form>
      <p className="text-sm text-soft">The coach sees your plan, equipment and lifts, not your name or body weight. Nothing changes until you approve it.</p>
    </div>
  )
}

const Bubble = ({ who, text, ref }: Said & { ref?: Ref<HTMLLIElement> }) => (
  <li ref={ref} className={cx('w-fit max-w-[88%] rounded-3xl px-4 py-2.5 break-words whitespace-pre-line', who === 'me' ? 'ml-auto rounded-br-md bg-main text-on-main' : 'rounded-bl-md bg-sunk')}>
    <span className="sr-only">{who === 'me' ? 'You: ' : 'Coach: '}</span>{text}
  </li>
)
