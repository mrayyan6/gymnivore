import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { EQUIPMENT_TYPES, muscleLabel, type Exercise } from '@/data/exercises'
import { ownId, toExercise } from '@/data/own'
import type { Muscle, OwnExercise } from '@/data/types'
import { save } from '@/lib/db'
import { AiBusy, useAi, useSave } from '@/screens/food/parts'
import { MusclePicker, Select } from '@/screens/plan/controls'
import { Button, Field, Notice, Sheet } from '@/ui/kit'
import { ARMS, BASES, GEARS, LEGS, TRUNKS } from './figure/choices'
import type { FigureSpec } from './figure/custom'
import { Preview } from './figure/Figure'
import { draftOf, type Draft } from './NewExercise.draft'

/** The button under every list of exercises. */
export function NewExerciseButton({ name = '', onMade }: { name?: string; onMade: (e: Exercise) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}><Plus size={18} />Add a new exercise</Button>
      <Sheet title="New exercise" open={open} onClose={() => setOpen(false)}><Maker name={name} onMade={(e) => { setOpen(false); onMade(e) }} /></Sheet>
    </>
  )
}

function Maker({ name: first, onMade }: { name: string; onMade: (e: Exercise) => void }) {
  const [name, setName] = useState(first)
  const [about, setAbout] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [known, setKnown] = useState(true)
  const [problem, setProblem] = useState('')
  const ai = useAi('exercise')
  const { error, busy, run } = useSave()
  const make = async () => {
    setProblem('')
    const reply = await ai.ask({ name: name.trim(), about: about.trim() })
    if (!reply) return
    if (!reply.ok) return setProblem(reply.error)
    setKnown(reply.data.known); setDraft(draftOf(reply.data, crypto.randomUUID()))
  }
  const store = (d: Draft) => run(async () => {
    await save('my_exercises', { ...d, name: d.name.trim().slice(0, 60) || name.trim(), figure: d.figure as OwnExercise['figure'] })
    onMade(toExercise(d))
  })

  if (ai.busy) return <AiBusy text="Writing the steps and drawing the movement." onCancel={ai.cancel} />
  if (!draft) return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void make() }}>
      <Field label="Name" maxLength={60} autoComplete="off" placeholder="Bulgarian split squat" value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="How do you do it?" hint="Optional. It helps with a rare exercise or a special machine." maxLength={300} autoComplete="off" value={about} onChange={(e) => setAbout(e.target.value)} />
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Button look="main" type="submit" className="min-h-14 w-full text-lg" disabled={!name.trim()}>Make it</Button>
      <p className="text-sm text-soft">The AI writes the steps and chooses the movement for the drawing. This needs internet once. After that it all works offline.</p>
    </form>
  )
  return <Check draft={draft} known={known} busy={busy} error={error} onChange={setDraft} onBack={() => setDraft(null)} onSave={() => void store(draft)} />
}

const options = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => <option key={k} value={k}>{`${k.replaceAll('_', ' ')}: ${v}`}</option>)

function Check({ draft, known, busy, error, onChange, onBack, onSave }: { draft: Draft; known: boolean; busy: boolean; error: string; onChange: (d: Draft) => void; onBack: () => void; onSave: () => void }) {
  const [fixing, setFixing] = useState(false)
  const shown = useMemo(() => ({ ...toExercise(draft), id: `${ownId(draft.id)}` }), [draft])
  const figure = draft.figure
  const set = (patch: Partial<FigureSpec>) => onChange({ ...draft, figure: { ...(figure ?? START), ...patch } })
  const pick = (label: string, key: 'base' | 'arms' | 'legs' | 'trunk' | 'gear', from: Record<string, string>) =>
    <Select label={label} value={(figure ?? START)[key]} onChange={(e) => set({ [key]: e.target.value })}>{options(from)}</Select>
  return (
    <div className="space-y-5">
      {!known && <Notice tone="warn">The AI is not sure about this exercise. Check it closely, or go back and describe it.</Notice>}
      {figure ? <Preview exercise={shown} spec={figure} /> : <Notice>There is no drawing yet, because this movement is not one the app can draw well. You can choose the closest one.</Notice>}
      {figure && <p className="font-semibold">Does this movement look right?</p>}
      <Button className="w-full" aria-expanded={fixing} onClick={() => { setFixing(!fixing); if (!figure) set({}) }}>{fixing ? 'Close' : 'Change the movement'}</Button>
      {fixing && <div className="space-y-3">{pick('Position', 'base', BASES)}{pick('Arms', 'arms', ARMS)}{pick('Legs', 'legs', LEGS)}{pick('Upper body', 'trunk', TRUNKS)}{pick('Equipment in the drawing', 'gear', GEARS)}
        <Select label="Seen from" value={(figure ?? START).view} onChange={(e) => set({ view: e.target.value as FigureSpec['view'] })}><option value="side">The side</option><option value="front">The front</option><option value="back">The back</option></Select></div>}
      <Field label="Name" maxLength={60} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} />
      <MusclePicker label="Main muscle" value={[draft.muscle]} max={1} onChange={([m]) => m && onChange({ ...draft, muscle: m, helps: draft.helps.filter((h) => h !== m) })} />
      {draft.helps.length > 0 && <p className="text-soft">Also works {draft.helps.map((m: Muscle) => muscleLabel(m).toLowerCase()).join(' and ')}, counted as half a set.</p>}
      <div><h3 className="mb-1 font-semibold">Steps</h3><ol className="list-decimal space-y-1 pl-6">{draft.guide.steps?.map((s) => <li key={s}>{s}</li>)}</ol></div>
      <p className="text-soft">Equipment: {draft.needs.length ? draft.needs.map((n) => EQUIPMENT_TYPES[n as keyof typeof EQUIPMENT_TYPES]).join(' or ') : 'none'}. {draft.load === 'per hand' ? 'Weights are per hand. ' : ''}{draft.per_side ? 'Left and right one after the other.' : ''}</p>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="main" className="min-h-14 w-full text-lg" disabled={busy || !draft.name.trim()} onClick={onSave}>Looks right, save it</Button>
      <Button className="w-full" onClick={onBack}>Try again</Button>
    </div>
  )
}
const START: FigureSpec = { base: 'stand', arms: 'hang', legs: 'still', trunk: 'still', gear: 'none', view: 'side', one_side: false, go: 'Go', back: 'Back slowly' }
