import { useState } from 'react'
import { Image, Pencil, Plus, Trash2 } from 'lucide-react'
import { shrinkPhoto } from '@/ai/photo'
import type { AiOutput } from '@/ai/contract'
import type { Activity, ActivityKind, BodyLog } from '@/data/types'
import { DEMO_SITE } from '@/lib/account'
import { addDays, formatDate, today } from '@/lib/dates'
import { change, save } from '@/lib/db'
import { ACTIVITIES, activityText, burned, latestWeight, LIMITS } from '@/rules/activity'
import { Button, Card, Field, IconButton, Notice, Sheet } from '@/ui/kit'
import { InputError, parseNumber, whole } from './logic'
import { AiBusy, Choices, useAi, useSave } from './parts'
import { PickButton } from './PhotoPicker'

type Text = Record<'minutes' | 'km' | 'steps' | 'kcal', string>
type Form = { kind: ActivityKind; source: Activity['source'] } & Text
const EMPTY: Form = { kind: 'walk', source: 'manual', minutes: '', km: '', steps: '', kcal: '' }
const KINDS = (Object.keys(ACTIVITIES) as ActivityKind[]).map((id) => ({ id, label: ACTIVITIES[id].label }))
const show = (n: number | null) => (n === null ? '' : String(n))
const toForm = (a: Activity): Form => ({ kind: a.kind, source: a.source, minutes: show(a.minutes), km: show(a.km), steps: show(a.steps), kcal: show(a.kcal) })

function read(form: Form): Pick<Activity, 'kind' | 'source' | 'minutes' | 'km' | 'steps' | 'kcal'> {
  const number = (field: keyof Text, name: string) => {
    if (!form[field].trim()) return null
    const n = parseNumber(form[field])
    if (n === null || !(n >= 0) || n > LIMITS[field]) throw new InputError(`${name} must be a number from 0 to ${LIMITS[field].toLocaleString('en-GB')}.`)
    return field === 'steps' ? Math.round(n) : Math.round(n * 100) / 100
  }
  const out = { kind: form.kind, source: form.source, minutes: number('minutes', 'Minutes'), km: number('km', 'Kilometres'), steps: number('steps', 'Steps'), kcal: number('kcal', 'Calories') }
  if (out.kind === 'steps' ? !out.steps : !out.minutes && !out.km && !out.kcal) throw new InputError(out.kind === 'steps' ? 'Enter your steps.' : 'Enter the minutes or the kilometres.')
  return out
}

/** Sport, walks and steps of one day. They raise the calorie target, because the normal target only has lifting in it. */
export function ActivityCard({ date, activities, bodyLogs, extra, foodOnly }: { date: string; activities: Activity[]; bodyLogs: BodyLog[]; extra: number; foodOnly: boolean }) {
  const [form, setForm] = useState<{ id?: string; start: Form } | null>(null)
  const { error, busy, run } = useSave()
  const list = activities.filter((a) => a.local_date === date), kg = latestWeight(bodyLogs, date)
  return (
    <Card>
      <h2 className="font-semibold">Moving</h2>
      {list.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {list.map((a) => {
            const kcal = Math.round(burned(a, kg) / 10) * 10
            return (
              <li key={a.id} className="flex items-center gap-1 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{ACTIVITIES[a.kind].label}{a.source === 'health' && <span className="font-normal text-soft">, from your phone</span>}</p>
                  <p className="text-sm text-soft">{[activityText(a), a.kind === 'steps' && !kcal ? 'a normal day' : `about ${whole(kcal)} kcal`].filter(Boolean).join(', ')}</p>
                </div>
                <IconButton label={`Edit ${ACTIVITIES[a.kind].label}`} onClick={() => setForm({ id: a.id, start: toForm(a) })}><Pencil size={18} /></IconButton>
                <IconButton label={`Delete ${ACTIVITIES[a.kind].label}`} disabled={busy} onClick={() => void run(() => change('activities', a.id, { deleted: true }))}><Trash2 size={18} /></IconButton>
              </li>
            )
          })}
        </ul>
      )}
      {list.length > 0 && <p className="mt-1">{extra ? <>Your target is <strong>{whole(extra)} kcal higher</strong> for it.</> : 'This is too little to change your target.'}</p>}
      {!list.length && <p className="mt-1 text-soft">Went for a walk, a run or to play something? Your calorie target goes up for it.</p>}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button className="mt-3 w-full" onClick={() => setForm({ start: EMPTY })}><Plus size={18} />Add a walk, sport or steps</Button>
      <Sheet title={form?.id ? 'Change this' : 'What did you do?'} open={form !== null} onClose={() => setForm(null)}>{form && <ActivityForm key={form.id ?? 'new'} {...form} date={date} activities={activities} kg={kg} foodOnly={foodOnly} onClose={() => setForm(null)} />}</Sheet>
    </Card>
  )
}

function ActivityForm({ id, start, date, activities, kg, foodOnly, onClose }: { id?: string; start: Form; date: string; activities: Activity[]; kg: number; foodOnly: boolean; onClose: () => void }) {
  const [form, setForm] = useState(start)
  const [found, setFound] = useState<AiOutput<'activity'>['activities']>([])
  const [note, setNote] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null)
  const [preparing, setPreparing] = useState(false)
  const { error, busy, run } = useSave()
  const ai = useAi('activity')
  const type = (field: keyof Text) => ({ value: form[field], inputMode: 'decimal' as const, autoComplete: 'off', onChange: (e: { target: { value: string } }) => setForm({ ...form, [field]: e.target.value }) })
  const use = (a: (typeof found)[number]) => setForm({ kind: a.kind === 'gym' ? 'other' : a.kind, source: 'photo', minutes: show(a.minutes), km: show(a.km), steps: show(a.steps), kcal: show(a.kcal) })

  const readPhoto = async (file: File) => {
    setNote(null); setFound([]); setPreparing(true)
    // A long screenshot needs more detail than a photo of food.
    const photo = await shrinkPhoto(file, 1600).then((p) => p.base64, () => null)
    setPreparing(false)
    if (!photo) return setNote({ tone: 'bad', text: 'The app could not read that picture. Type the numbers in below.' })
    const reply = await ai.ask({ photo })
    if (!reply) return
    if (!reply.ok) return setNote({ tone: 'bad', text: reply.error })
    // Lifting is in the normal target, but not for someone who only tracks food.
    const list = reply.data.activities.filter((a) => foodOnly || a.kind !== 'gym')
    if (!list.length) return setNote({ tone: 'bad', text: reply.data.activities.length ? 'That is a gym workout. Those are already in your normal target.' : 'The AI found no activity in that picture. Type the numbers in below.' })
    setFound(list); use(list[0])
    setNote({ tone: 'good', text: 'Read from your screenshot. Check the numbers, then save.' })
  }
  const estimate = () => { try { return Math.round(burned(read(form), kg) / 10) * 10 } catch { return null } }
  const submit = () => run(async () => {
    // A corrected workout is the user's own from now on. Otherwise the phone would send its old numbers over it. Steps keep growing, so those stay with the phone.
    const text = read(form), row = { ...text, source: text.source === 'health' && text.kind !== 'steps' ? 'manual' as const : text.source, local_date: date }
    if (id) await change('activities', id, row); else await save('activities', row)
    onClose()
  })
  if (ai.busy || preparing) return <AiBusy text="Reading your screenshot." onCancel={() => { ai.cancel(); setPreparing(false) }} />
  const kcal = estimate()
  const same = activities.find((a) => a.id !== id && !a.deleted && a.kind === form.kind && a.local_date === date)
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {!id && (
        <div className="space-y-2">
          <div className="grid"><PickButton main label="Read a screenshot" icon={Image} onPick={(f) => void readPhoto(f)} /></div>
          <p className="text-sm text-soft">From Samsung Health or any other sports app. {DEMO_SITE ? 'In this demo the picture stays in your browser.' : "The picture goes to Google's free AI, or to Groq when Google is busy, and Gymnivore does not keep it."}</p>
        </div>
      )}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      {found.length > 1 && <Choices label="Which one?" options={found.map((a, i) => ({ id: String(i), label: a.kind === 'gym' ? 'Gym' : ACTIVITIES[a.kind].label }))} value={null} onChange={(i) => use(found[Number(i)])} />}
      {/* Steps from the phone keep growing, so they cannot turn into something else. */}
      {id && start.source === 'health' ? <p className="font-medium">{ACTIVITIES[form.kind].label}, from your phone</p> : <Choices label="Kind" options={KINDS} value={form.kind} onChange={(kind) => setForm({ ...form, kind })} />}
      {!id && same && <Notice tone="warn">{ACTIVITIES[same.kind].label} is already there for this day: {activityText(same)}{same.source === 'health' && ', from your phone'}. {form.kind === 'steps' ? 'Only the higher number counts.' : 'Only add another one if you did it twice.'}</Notice>}
      {form.kind === 'steps' ? <Field label="Steps in the whole day" {...type('steps')} /> : (
        <div className="grid grid-cols-2 gap-3"><Field label="Minutes" {...type('minutes')} /><Field label="Kilometres" {...type('km')} /></div>
      )}
      {form.kind !== 'steps' && <Field label="Calories on your watch" hint="Optional. Watches often count too high, so the app uses it with care." {...type('kcal')} />}
      {kcal !== null && kcal > 0 && <p>About <strong className="font-num text-xl tabular-nums">{whole(kcal)}</strong> kcal burned.</p>}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="main" type="submit" className="min-h-14 w-full text-lg" disabled={busy}>{id ? 'Save' : date === today() ? 'Add to today' : `Add to ${formatDate(date, { weekday: 'long' })}`}</Button>
      {!id && date === today() && <p className="text-sm text-soft">Was it yesterday? Go to {formatDate(addDays(date, -1), { weekday: 'long' })} first with the arrow at the top.</p>}
    </form>
  )
}
