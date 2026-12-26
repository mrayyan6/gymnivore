import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Camera, ChartColumn, ChevronLeft, ChevronRight, Image, Pencil, Plus, ScanBarcode, Trash2 } from 'lucide-react'
import type { FoodEntry } from '@/data/types'
import { addDays, formatDate, today } from '@/lib/dates'
import { useRows, useSettings } from '@/lib/useData'
import { dayTarget, extraFor } from '@/rules/activity'
import { Button, Card, cx, IconButton, Notice, Page, Ring } from '@/ui/kit'
import { ActivityCard } from './food/ActivityCard'
import { AddFood } from './food/AddFood'
import { CalorieCheck } from './food/CalorieCheck'
import { EditEntry } from './food/EditEntry'
import { rangeText } from './food/estimate'
import { Ideas } from './food/IdeasSheet'
import { dayTotals, entriesOn, kcalColour, pickDate, recentFoods, repeatDraft, whole, type Draft } from './food/logic'
import { MyDishes } from './food/MyDishes'
import { PickButton } from './food/PhotoPicker'
import { Amounts, macroText, UndoBar, useSave, useUndo } from './food/parts'
import { addEntries, setDeleted } from './food/store'

const left = (target: number, eaten: number) => Math.round(target) - Math.round(eaten)
const names = (list: { name: string }[]) => (list.length === 1 ? list[0].name : `${list.length} foods`)

/** How much is left, in a ring that shows what was eaten */
function Amount({ label, unit, eaten, target, colour, big }: { label: string; unit: string; eaten: number; target: number | null; colour: string; big?: boolean }) {
  const rest = target === null ? null : left(target, eaten)
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <Ring value={target ? eaten / target : 0} colour={colour} edge={colour === 'var(--kcal-over)' ? 'var(--kcal-edge)' : undefined} size={big ? 176 : 112} width={big ? 9 : 11}>
        <span className={cx('font-num font-semibold tabular-nums', big ? 'text-5xl' : 'text-3xl')}>{whole(rest === null ? eaten : Math.abs(rest))}{!big && ` ${unit}`}</span>
        <span className={big ? 'mt-1 text-soft' : 'mt-0.5 text-xs text-soft'}>{big ? `${unit} ` : ''}{rest === null ? 'eaten' : rest >= 0 ? 'left' : 'over'}</span>
      </Ring>
      <p className="text-sm text-soft tabular-nums"><span className="block font-medium text-ink">{label}</span>{target !== null && `${whole(eaten)} of ${whole(target)}`}</p>
    </div>
  )
}

function EntryRow({ entry, busy, onEdit, onDelete }: { entry: FoodEntry; busy: boolean; onEdit: () => void; onDelete: () => void }) {
  const range = rangeText(entry.kcal_low, entry.kcal_high)
  return (
    <li className="flex items-center gap-1 py-2">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{entry.name}{entry.quantity !== 1 && <span className="font-normal text-soft">, {entry.quantity} portions</span>}</p>
        <Amounts kcal={entry.kcal} protein={entry.protein_g} carbs={entry.carbs_g} fat={entry.fat_g} />
        {range && <p className="text-sm text-soft tabular-nums">Estimate, likely {range}</p>}
      </div>
      <IconButton label={`Edit ${entry.name}`} onClick={onEdit}><Pencil size={18} /></IconButton>
      <IconButton label={`Delete ${entry.name}`} disabled={busy} onClick={onDelete}><Trash2 size={18} /></IconButton>
    </li>
  )
}

type Open = 'add' | 'scan' | 'dishes' | 'ideas' | null
export default function Food() {
  const [params, setParams] = useSearchParams()
  const now = today()
  const date = pickDate(params.get('date'), now)
  const entries = useRows('food_entries')
  const foods = useRows('foods')
  const settings = useSettings(), activities = useRows('activities'), bodyLogs = useRows('body_logs')
  const [open, setOpen] = useState<Open>(null)
  const [photo, setPhoto] = useState<File>()
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const undo = useUndo()
  const { error, busy, run } = useSave()

  const close = () => { setOpen(null); setPhoto(undefined) }
  const addPhoto = (file: File) => { setPhoto(file); setOpen('add') }
  const goTo = (d: string) => setParams(d === now ? {} : { date: d }, { replace: true })
  const add = async (drafts: Draft[], own?: string[]) => {
    const ids = await addEntries(date, drafts, own)
    close(); undo.show({ text: `Added ${names(drafts)}`, undo: () => setDeleted('food_entries', ids, true) })
  }
  const drop = (e: FoodEntry) => run(async () => { await setDeleted('food_entries', [e.id], true); undo.show({ text: `Deleted ${e.name}`, undo: () => setDeleted('food_entries', [e.id], false) }) })

  const nav = (
    <div className="mb-4 flex items-center justify-between">
      <IconButton label="Previous day" onClick={() => goTo(addDays(date, -1))}><ChevronLeft size={22} /></IconButton>
      <p className="text-center font-semibold" aria-live="polite">{date === now ? 'Today' : formatDate(date)}</p>
      <IconButton label="Next day" disabled={date === now} onClick={() => goTo(addDays(date, 1))}><ChevronRight size={22} /></IconButton>
    </div>
  )
  if (!entries || !foods || !settings || !activities || !bodyLogs) return <Page title="Food">{nav}<p className="text-soft">Loading</p></Page>

  const list = entriesOn(entries, date)
  const recent = recentFoods(entries)
  const total = dayTotals(list)
  const { protein_target_g: protein } = settings
  const target = dayTarget(date, { settings, activities, entries, bodyLogs }), kcal = target?.total ?? null
  const missing = kcal === null ? (protein === null ? 'calorie and protein targets' : 'calorie target') : protein === null ? 'protein target' : null

  return (
    <Page title="Food" glow="chest" action={<Button look="quiet" className="-mr-4" onClick={() => setOpen('dishes')}>My dishes</Button>}>
      {nav}
      <div className="space-y-4">
        <section aria-label="Eaten so far" className="space-y-3">
          <div className="flex items-center justify-around gap-3">
            <Amount big label="Calories" unit="kcal" eaten={total.kcal} target={kcal} colour={kcal === null ? 'var(--track)' : kcalColour(total.kcal, kcal)} />
            <Amount label="Protein" unit="g" eaten={total.protein} target={protein} colour="var(--biceps)" />
          </div>
          {list.length > total.partly && <p className="text-center text-sm text-soft tabular-nums">{total.partly > 0 && 'At least '}{macroText(total.carbs, total.fat)}</p>}
          {target && target.total > target.base && <p className="text-center">{whole(target.base)}{target.extra > 0 && <> + <strong>{whole(target.extra)}</strong> for moving</>}{target.carry > 0 && <> + <strong>{whole(target.carry)}</strong> you missed yesterday</>}</p>}
          {total.unknown > 0 && <p className="text-sm text-soft">{total.unknown === 1 ? '1 food is' : `${total.unknown} foods are`} missing calories or protein, so the real total is higher.</p>}
          {missing && <Link to="/settings" className="inline-flex min-h-11 items-center font-semibold text-accent underline">Set your {missing}</Link>}
        </section>
        {date === now && <CalorieCheck date={now} settings={settings} entries={entries} />}
        <div className="grid gap-2 sm:grid-cols-2">
          <PickButton main label="Take a photo of your food" icon={Camera} capture="environment" onPick={addPhoto} />
          <PickButton label="Upload a photo" icon={Image} onPick={addPhoto} />
          <Button onClick={() => setOpen('scan')}><ScanBarcode size={18} /><span>Scan a barcode<span className="block text-xs font-normal text-soft">Still being tested</span></span></Button>
          <Button onClick={() => setOpen('add')}><Plus size={18} />Add food another way</Button>
          {date === now && kcal !== null && <Button onClick={() => setOpen('ideas')}>What can I eat with what is left today</Button>}
        </div>
        <Link to="/progress" className="flex min-h-11 items-center justify-center gap-2 font-semibold text-accent"><ChartColumn size={18} />See your week</Link>
        {error && <Notice tone="bad">{error}</Notice>}
        <ActivityCard key={date} date={date} activities={activities} bodyLogs={bodyLogs} foodOnly={settings.food_only === true} extra={extraFor(date, { activities, bodyLogs })} />
        <Card>
          <h2 className="font-semibold">Eaten</h2>
          {list.length === 0 && <p className="mt-1 text-soft">Nothing logged for this day yet. Take a photo to start.</p>}
          <ul className="divide-y divide-line">{list.map((e) => <EntryRow key={e.id} entry={e} busy={busy} onEdit={() => setEditing(e)} onDelete={() => void drop(e)} />)}</ul>
        </Card>
        {recent.length > 0 && (
          <Card>
            <h2 className="font-semibold">Add again</h2>
            <ul className="divide-y divide-line">
              {recent.map((e) => (
                <li key={e.id}>
                  <button type="button" disabled={busy} aria-label={`Add ${e.name} again`} onClick={() => void run(() => add([repeatDraft(e)]))} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-50">
                    <span className="min-w-0"><span className="block font-medium break-words">{e.name}{e.quantity !== 1 && <span className="font-normal text-soft">, {e.quantity} portions</span>}</span><Amounts kcal={e.kcal} protein={e.protein_g} /></span>
                    <Plus aria-hidden size={20} className="shrink-0 text-accent" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <AddFood open={open === 'add' || open === 'scan'} first={open === 'scan' ? 'barcode' : undefined} onClose={close} foods={foods} firstPhoto={photo} onAdd={add} />
      <MyDishes open={open === 'dishes'} onClose={close} foods={foods} />
      {kcal !== null && <Ideas open={open === 'ideas'} onClose={close} foods={foods} goal={settings.goal_mode} kcalLeft={left(kcal, total.kcal)} proteinLeft={protein === null ? null : left(protein, total.protein)} onAdd={add} />}
      <EditEntry entry={editing} onClose={() => setEditing(null)} />
      <UndoBar undo={undo} floating />
    </Page>
  )
}
