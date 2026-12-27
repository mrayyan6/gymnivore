import { useRef, useState, type ChangeEvent } from 'react'
import { deliver, exportJson, exportSetsCsv } from '@/data/exportData'
import { exercise } from '@/data/exercises'
import { mondaysFrom, preview, suggestEasyWeeks, type Preview, type StartWeight } from '@/data/fitnotes'
import type { UserSettings } from '@/data/types'
import { daysBetween, formatDate, today } from '@/lib/dates'
import { db } from '@/lib/db'
import { updateSettings, useSettings } from '@/lib/useData'
import { Button, Card, Notice } from '@/ui/kit'

const day = (d: string) => formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' })
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export default function DataTools({ foodOnly }: { foodOnly: boolean }) {
  return <div className="space-y-4">{!foodOnly && <ImportCard />}<ExportCard foodOnly={foodOnly} /></div>
}

type Step = { at: 'start' } | { at: 'busy'; text: string } | { at: 'failed'; text: string } | { at: 'ready'; file: Preview } | { at: 'done'; file: Preview; sets: number; days: number; lastTrained: string | null }

function ImportCard() {
  const settings = useSettings()
  const picker = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>({ at: 'start' })

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0]
    e.target.value = ''
    if (!chosen) return
    setStep({ at: 'busy', text: 'Reading the file' })
    try { setStep({ at: 'ready', file: await preview(await chosen.text()) }) }
    catch (err) { setStep({ at: 'failed', text: err instanceof Error ? err.message : 'The file could not be read.' }) }
  }
  const run = async (file: Preview) => {
    setStep({ at: 'busy', text: 'Importing' })
    try {
      const result = await file.run()
      const dates = (await db().sets.toArray()).filter((s) => !s.deleted && s.status !== 'skipped').map((s) => s.local_date)
      setStep({ at: 'done', file, ...result, lastTrained: dates.sort().at(-1) ?? null })
    } catch { setStep({ at: 'failed', text: 'The import stopped before the end. Choose the file again to finish it. Nothing is added twice.' }) }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">Import from FitNotes</h2>
      <p className="mb-3 text-soft">In FitNotes, open Settings and export your workouts as a CSV file. You see what is in it before anything is saved.</p>
      <input ref={picker} type="file" accept=".csv,text/*,application/vnd.ms-excel" className="hidden" onChange={(e) => void read(e)} />
      {step.at === 'busy' ? <p role="status" className="flex min-h-11 items-center text-soft">{step.text}</p> : (
        <Button look={step.at === 'start' || step.at === 'failed' ? 'main' : 'plain'} onClick={() => picker.current?.click()}>{step.at === 'start' ? 'Choose the CSV file' : 'Choose another file'}</Button>
      )}
      {step.at === 'failed' && <div className="mt-3"><Notice tone="bad">{step.text}</Notice></div>}
      {step.at === 'ready' && <PreviewView file={step.file} onRun={() => void run(step.file)} />}
      {step.at === 'done' && (
        <div className="mt-3 space-y-5">
          <Notice tone="good">{step.sets ? `Imported ${count(step.sets, 'set')} on ${count(step.days, 'day')}.` : 'Nothing new was added.'}</Notice>
          {settings && <Review suggestions={step.file.startWeights} settings={settings} lastTrained={step.lastTrained} />}
        </div>
      )}
    </Card>
  )
}

function PreviewView({ file, onRun }: { file: Preview; onRun: () => void }) {
  if (!file.total && !file.unknown.length && !file.problems.length) return <div className="mt-3"><Notice tone="warn">There are no sets in this file.</Notice></div>
  const skipped = file.unknown.reduce((n, u) => n + u.sets, 0)
  return (
    <div className="mt-4 space-y-3">
      {file.newSets > 0 ? <p><span className="font-num text-4xl leading-none font-semibold tabular-nums">{file.newSets}</span> new {file.newSets === 1 ? 'set' : 'sets'} on {count(file.newDays, 'day')}</p>
        : <p className="font-medium">Nothing new to import.</p>}
      <ul className="space-y-1">
        {file.from && file.to && <li>The file has {count(file.total, 'set')} of {count(file.exercises, 'exercise')}, {file.from === file.to ? `on ${day(file.from)}` : `from ${day(file.from)} to ${day(file.to)}`}.</li>}
        {file.alreadyHere > 0 && <li>{count(file.alreadyHere, 'set')} came in with an earlier import and will not be added again.</li>}
        {file.newSets > 0 && file.placeholders > 0 && <li>{count(file.placeholders, 'set')} with a stand in weight of 1 kg will be kept in your history but not used for progress.</li>}
        {file.keptDays.length > 0 && <li>Left alone, because you logged them in the app: {file.keptDays.map(day).join(', ')}.</li>}
      </ul>
      {file.unknown.length > 0 && (
        <div className="rounded-2xl border border-warn px-3 py-2">
          <p className="font-medium text-warn">{count(skipped, 'set')} will be skipped, because the app does not know these exercises:</p>
          <ul className="list-disc pl-5">{file.unknown.map((u) => <li key={u.name} className="break-words">{u.name}, {count(u.sets, 'set')}</li>)}</ul>
        </div>
      )}
      {file.problems.length > 0 && (
        <details className="rounded-2xl border border-warn px-3 py-2">
          <summary className="min-h-11 cursor-pointer content-center font-medium text-warn">{count(file.problems.length, 'row')} cannot be used</summary>
          <ul>{file.problems.map((p) => <li key={p.line} className="break-words">Line {p.line}. {p.text}</li>)}</ul>
        </details>
      )}
      {file.newSets > 0 ? <Button look="main" className="w-full" onClick={onRun}>Import {count(file.newSets, 'set')}</Button>
        : file.startWeights.length > 0 && <Button className="w-full" onClick={onRun}>Review your weights</Button>}
    </div>
  )
}

const readWeight = (text: string) => { const n = Number(text.trim().replace(',', '.')); return n > 0 && n <= 1000 ? Math.round(n * 100) / 100 : null }

function Review({ suggestions, settings, lastTrained }: { suggestions: StartWeight[]; settings: UserSettings; lastTrained: string | null }) {
  const now = today()
  const [typed, setTyped] = useState<Record<string, string>>({})
  // A return that is already over does not count as a choice for the next one.
  const current = settings.comeback_start && daysBetween(settings.comeback_start, now) < 14 ? settings.comeback_start : null
  const [easy, setEasy] = useState(current != null || suggestEasyWeeks(lastTrained, now))
  const mondays = [...new Set([...(current ? [current] : []), ...mondaysFrom(now, 5)])]
  const [monday, setMonday] = useState(mondays[0])
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null)
  const text = (s: StartWeight) => typed[s.exercise_id] ?? String(settings.start_weights[s.exercise_id] ?? s.weight_kg)
  const edit = (change: () => void) => { change(); setMessage(null) }

  const submit = async () => {
    const weights: Record<string, number> = {}, wrong: string[] = []
    for (const s of suggestions) { const n = readWeight(text(s)); if (n == null) wrong.push(exercise(s.exercise_id).name); else weights[s.exercise_id] = n }
    if (wrong.length) return setMessage({ tone: 'bad', text: `Enter a weight above 0 for: ${wrong.join(', ')}.` })
    try {
      await updateSettings({ start_weights: { ...settings.start_weights, ...weights }, comeback_start: easy ? monday : null })
      setTyped({}); setMessage({ tone: 'good', text: easy ? `Saved. Your easier weeks start on ${day(monday)}.` : 'Saved.' })
    } catch { setMessage({ tone: 'bad', text: 'Could not save on this device. Try again.' }) }
  }

  return (
    <div>
      <h3 className="text-lg font-bold">Your start weights</h3>
      <p className="mb-2 text-soft">Taken from your last session of each lift. Change any that are not right.</p>
      <ul className="divide-y divide-line">
        {suggestions.map((s) => {
          const e = exercise(s.exercise_id)
          return (
            <li key={s.exercise_id}>
              <label className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1"><span className="block font-medium">{e.name}</span><span className="block text-sm text-soft">{s.weight_kg} kg on {formatDate(s.date, { day: 'numeric', month: 'short' })}{e.load === 'per hand' ? ', each hand' : e.load === 'added' ? ', added weight' : ''}</span></span>
                <input inputMode="decimal" autoComplete="off" aria-label={`${e.name}, weight in kg`} value={text(s)} onFocus={(ev) => ev.target.select()} onChange={(ev) => edit(() => setTyped({ ...typed, [s.exercise_id]: ev.target.value }))}
                  className="min-h-11 w-20 shrink-0 rounded-2xl border border-line bg-bg px-2 text-right font-num text-2xl font-semibold tabular-nums" />
                <span className="text-soft">kg</span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 border-t border-line pt-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <span className="flex-1 font-medium">Ease back in over two weeks</span>
          <input type="checkbox" role="switch" checked={easy} onChange={(e) => edit(() => setEasy(e.target.checked))} className="size-6 shrink-0 accent-accent" />
        </label>
        <p className="text-sm text-soft">About two thirds of the sets, with lighter weights. The full plan is back in week 3.</p>
        {easy && (
          <label className="mt-3 block">
            <span className="mb-1 block font-medium">Start on</span>
            <select value={monday} onChange={(e) => edit(() => setMonday(e.target.value))} className="min-h-11 w-full rounded-2xl border border-line bg-bg px-3">{mondays.map((m) => <option key={m} value={m}>{formatDate(m)}</option>)}</select>
          </label>
        )}
      </div>
      <Button look="main" className="mt-4 w-full" onClick={() => void submit()}>Save these weights</Button>
      {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
    </div>
  )
}

function ExportCard({ foodOnly }: { foodOnly: boolean }) {
  const [state, setState] = useState<{ busy: boolean; tone: 'good' | 'bad'; text: string }>({ busy: false, tone: 'good', text: '' })
  const send = async (name: string, type: string, build: () => Promise<string>) => {
    setState({ busy: true, tone: 'good', text: '' })
    try { const result = await deliver(name, type, await build()); setState({ busy: false, tone: 'good', text: { shared: 'Shared.', downloaded: `Saved ${name} to your downloads.`, cancelled: '' }[result] }) }
    catch { setState({ busy: false, tone: 'bad', text: 'The file could not be made. Try again.' }) }
  }
  return (
    <Card>
      <h2 className="text-lg font-bold">Export your data</h2>
      <p className="mb-3 text-soft">The full copy has everything except photos and widget tokens.{!foodOnly && ' The sets file opens in a spreadsheet.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={state.busy} onClick={() => void send(`gymnivore-${today()}.json`, 'application/json', exportJson)}>Full copy (JSON)</Button>
        {!foodOnly && <Button disabled={state.busy} onClick={() => void send(`gymnivore-sets-${today()}.csv`, 'text/csv', exportSetsCsv)}>Sets (CSV)</Button>}
      </div>
      {state.text && <div className="mt-3"><Notice tone={state.tone}>{state.text}</Notice></div>}
    </Card>
  )
}
