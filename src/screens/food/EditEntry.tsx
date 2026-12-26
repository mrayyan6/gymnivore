import { useState } from 'react'
import type { FoodEntry } from '@/data/types'
import { Field, Notice, Sheet } from '@/ui/kit'
import { editedEntry, parseNumber, scaled } from './logic'
import { FormButtons, useSave } from './parts'
import { editEntry } from './store'

const show = (n: number | null | undefined) => (n == null ? '' : String(n))

function Form({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const [text, setText] = useState({ name: entry.name, quantity: String(entry.quantity), kcal: show(entry.kcal), protein: show(entry.protein_g), carbs: show(entry.carbs_g), fat: show(entry.fat_g) })
  const { error, busy, run } = useSave()
  const setQuantity = (quantity: string) => {
    const n = parseNumber(quantity)
    if (n === null || !(n > 0)) return setText({ ...text, quantity })
    const next = scaled(entry, n)
    setText({ ...text, quantity, kcal: show(next.kcal), protein: show(next.protein_g), carbs: show(next.carbs_g), fat: show(next.fat_g) })
  }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await editEntry(entry.id, editedEntry(entry, text)); onClose() }) }}>
      <Field label="Name" autoComplete="off" maxLength={200} value={text.name} onChange={(e) => setText({ ...text, name: e.target.value })} />
      <Field label="Portions" inputMode="decimal" autoComplete="off" hint="Changing this also changes the numbers below." value={text.quantity} onChange={(e) => setQuantity(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories (kcal)" inputMode="decimal" autoComplete="off" value={text.kcal} onChange={(e) => setText({ ...text, kcal: e.target.value })} />
        <Field label="Protein (g)" inputMode="decimal" autoComplete="off" value={text.protein} onChange={(e) => setText({ ...text, protein: e.target.value })} />
        <Field label="Carbs (g)" inputMode="decimal" autoComplete="off" placeholder="Optional" value={text.carbs} onChange={(e) => setText({ ...text, carbs: e.target.value })} />
        <Field label="Fat (g)" inputMode="decimal" autoComplete="off" placeholder="Optional" value={text.fat} onChange={(e) => setText({ ...text, fat: e.target.value })} />
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <FormButtons label="Save changes" busy={busy} onCancel={onClose} />
    </form>
  )
}
export const EditEntry = ({ entry, onClose }: { entry: FoodEntry | null; onClose: () => void }) => (
  <Sheet title="Edit food" open={entry !== null} onClose={onClose}>{entry && <Form entry={entry} onClose={onClose} />}</Sheet>
)
