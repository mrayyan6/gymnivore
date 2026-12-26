import { useMemo, useState } from 'react'
import type { AiOutput } from '@/ai/contract'
import { WEEKDAYS } from '@/data/basePlan'
import { exercise, muscleLabel } from '@/data/exercises'
import type { Muscle } from '@/data/types'
import { today } from '@/lib/dates'
import { save } from '@/lib/db'
import { addedIn, attendance, buildGoal, checkGoal, cutsIn, describeCuts, describeGoal, gymHas, MAX_ADDED, MAX_MINUTES, shorten, type GoalChange, type GoalInput } from '@/rules/goal'
import { dayPlan } from '@/rules/plan'
import { Button, Notice } from '@/ui/kit'
import { AiReply, AskBox } from './AskBox'
import { BeforeAfter } from './BeforeAfter'
import { Choice, MusclePicker } from './controls'
import { listText, setsText } from './edit'
import { GoalEdit } from './GoalEdit'
import type { GoalData } from './GoalSection'
import { absNote, activeIn, goalEffect, monthName, replaceGoal } from './goalView'
import { useAction } from './useAction'
import { useAsk } from './useAsk'

/** `start` is an answer the coach already gave, so there is nothing to ask here. */
export function GoalSheet({ planItems, equipment, focuses, sets, settings, months, start: given, onClose }: GoalData & { months: string[]; start?: { request: string; answer: AiOutput<'goal'> }; onClose: () => void }) {
  const [month, setMonth] = useState(months[0])
  const [muscles, setMuscles] = useState<Muscle[]>(given?.answer.muscles ?? [])
  const [request, setRequest] = useState(given?.request ?? '')
  const [answer, setAnswer] = useState<AiOutput<'goal'> | null>(given?.answer ?? null)
  const [edited, setEdited] = useState<GoalChange[] | null>(null)
  const [editing, setEditing] = useState(false)
  const { busy, error, run } = useAction()
  const ai = useAsk('goal')

  const input = useMemo((): GoalInput => ({ muscles, planItems, equipment, settings, prefer: answer?.prefer, avoid: answer?.avoid }), [muscles, planItems, equipment, settings, answer])
  const proposal = useMemo(() => buildGoal(input), [input])
  const share = useMemo(() => attendance({ date: today(), planItems, focuses, settings, sets }), [planItems, focuses, settings, sets])
  const changes = edited ?? proposal.changes
  const problems = checkGoal(changes, input)
  const shorter = edited ? shorten(edited, input) : proposal.shorter
  const old = activeIn(focuses, month)[0]
  const start = month > today() ? month : today()
  const easy = dayPlan({ date: start, planItems, focuses, settings }).easyWeek
  const pick = (next: Muscle[]) => { ai.cancel(); setMuscles(next); setEdited(null); setEditing(false) }
  const edit = (next: GoalChange[]) => { ai.cancel(); setEdited(next) }
  const ask = async () => {
    setAnswer(null)
    const reply = await ai.ask({ text: request.trim() })
    if (!reply) return
    setAnswer(reply)
    if (reply.muscles.length) pick([...new Set(reply.muscles)])
  }
  const approve = async () => {
    const summary = edited ? describeGoal(edited) : proposal.summary
    if (await run(() => save('focuses', replaceGoal(focuses, { month, request_text: request.trim(), muscles, changes, summary })))) onClose()
  }

  return (
    <div className="space-y-5">
      {!given && <AskBox label="Tell the AI what you want this month" hint="Or skip this and pick the muscles yourself." placeholder="More abs this month" max={500} value={request} onChange={(t) => { ai.cancel(); setRequest(t) }}
        busy={ai.busy} error={ai.error} onAsk={() => void ask()} byHand={<p>You can still pick the muscles below. Your text is saved with the goal.</p>} />}
      {!given && answer && <GoalAnswer answer={answer} input={input} />}
      <Choice label="Month" value={month} onChange={setMonth} options={months.map((m) => ({ value: m, label: monthName(m) }))} />
      <MusclePicker label="What do you want more of?" hint="Pick 1 or 2." value={muscles} max={MAX_ADDED} onChange={pick} />
      {muscles.length > 0 && (
        <>
          {editing ? <GoalEdit changes={changes} input={input} onChange={edit} /> : (
            <div>
              <h3 className="text-lg font-bold">Added each week</h3>
              {addedIn(changes).length > 0 ? (
                <ul className="mt-1 divide-y divide-line border-y border-line">
                  {addedIn(changes).map((c) => (
                    <li key={`${c.weekday}${c.exercise_id}`} className="flex items-baseline justify-between gap-3 py-2">
                      <span><span className="block font-medium">{exercise(c.exercise_id).name}</span><span className="text-soft">{WEEKDAYS[c.weekday]}</span></span>
                      <span className="shrink-0 font-num text-xl font-semibold tabular-nums">{setsText(c)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-soft">Nothing yet.</p>}
              {!edited && <p className="mt-2 text-soft">{proposal.summary}</p>}
              {cutsIn(changes).length > 0 && <p className="mt-2 text-soft">This month only: 1 set less of {describeCuts(changes)}.</p>}
            </div>
          )}
          {changes.length > 0 && <BeforeAfter {...goalEffect(changes, planItems, settings.training_days)} />}
          {muscles.includes('abs') && <Notice>{absNote(settings.goal_mode)}</Notice>}
          {share != null && share < 2 / 3 && <Notice>You did about {Math.round(share * 100)} percent of your planned sets lately. Doing more of your normal workouts will help more than extra sets.</Notice>}
          {easy && <Notice>Your first two weeks are easier on purpose. The extra exercises start after {WEEKS_LEFT[easy]}.</Notice>}
          {old && <Notice tone="warn">This replaces your {old.muscles.map(muscleLabel).join(' and ').toLowerCase()} goal for {monthName(month)}.</Notice>}
          {shorter && <ShorterOffer changes={shorter} known={changes} onAccept={() => edit(shorter)} />}
          {(edited || editing) && problems.length > 0 && <Notice tone="bad">{problems.join(' ')}</Notice>}
          {error && <Notice tone="bad">{error}</Notice>}
          <Button look="main" className="w-full" disabled={busy || problems.length > 0} onClick={() => void approve()}>Approve for {monthName(month)}</Button>
          <Button className="w-full" onClick={() => setEditing(!editing)}>{editing ? 'Finish editing' : 'Edit'}</Button>
        </>
      )}
      <Button className="w-full" onClick={onClose}>Cancel</Button>
    </div>
  )
}

function GoalAnswer({ answer, input }: { answer: AiOutput<'goal'>; input: GoalInput }) {
  const has = gymHas(input.equipment)
  const names = (ids: string[]) => listText([...new Set(ids)].map((id) => exercise(id).name))
  const missing = answer.prefer.filter((id) => !has(exercise(id)))
  return (
    <div className="space-y-2">
      <AiReply text={answer.reply} />
      {answer.prefer.length > 0 && <p className="text-soft">Asked for: {names(answer.prefer)}.</p>}
      {answer.avoid.length > 0 && <p className="text-soft">Left out: {names(answer.avoid)}.</p>}
      {missing.length > 0 && <p className="text-warn">Your gym list has nothing for {names(missing)}.</p>}
      {!answer.muscles.length && <p className="text-soft">No muscle was chosen. Pick 1 or 2 below, or ask again.</p>}
    </div>
  )
}

function ShorterOffer({ changes, known, onAccept }: { changes: GoalChange[]; known: GoalChange[]; onAccept: () => void }) {
  const extra = changes.filter((c) => !known.some((k) => k.weekday === c.weekday && k.exercise_id === c.exercise_id))
  const added = addedIn(extra).map((c) => `${exercise(c.exercise_id).name} on ${WEEKDAYS[c.weekday]}`)
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-sunk p-3">
      <p>{added.length ? `${listText(added)} fits` : 'It fits'} in {MAX_MINUTES} minutes if you do 1 set less of {describeCuts(extra)}. This is for this month only.</p>
      <Button className="w-full" onClick={onAccept}>Make it shorter</Button>
    </div>
  )
}
const WEEKS_LEFT = { 1: 'both of them', 2: 'this one' }
