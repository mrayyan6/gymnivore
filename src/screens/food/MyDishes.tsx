import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Food } from '@/data/types'
import { Button, IconButton, Notice, Sheet } from '@/ui/kit'
import { DishFields } from './DishFields'
import { dishFrom, EMPTY_DISH, InputError, nameTaken } from './logic'
import { Amounts, FormButtons, UndoBar, useSave, useUndo } from './parts'
import { addDish, editDish, setDeleted } from './store'

const show = (n: number | null) => (n === null ? '' : String(n))
function DishForm({ dish, foods, onDone }: { dish?: Food; foods: Food[]; onDone: () => void }) {
  const [text, setText] = useState(dish ? { name: dish.name, portion: dish.portion_label, grams: show(dish.grams), kcal: String(dish.kcal), protein: String(dish.protein_g), carbs: show(dish.carbs_g), fat: show(dish.fat_g) } : EMPTY_DISH)
  const { error, busy, run } = useSave()
  const submit = () => run(async () => {
    const next = { ...dishFrom(text), barcode: dish?.barcode ?? null }
    if (nameTaken(foods, next.name, dish?.id)) throw new InputError('You already have a dish with this name.')
    await (dish ? editDish(dish.id, next) : addDish(next))
    onDone()
  })
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DishFields value={text} onChange={setText} portion />
      <p className="text-sm text-soft">Use the numbers for one portion.{dish && ' Days you already logged stay as they are.'}</p>
      {error && <Notice tone="bad">{error}</Notice>}
      <FormButtons label="Save dish" busy={busy} onCancel={onDone} />
    </form>
  )
}

function Body({ foods }: { foods: Food[] }) {
  const [editing, setEditing] = useState<Food | 'new' | null>(null)
  const undo = useUndo()
  const { error, busy, run } = useSave()
  if (editing) return <DishForm dish={editing === 'new' ? undefined : editing} foods={foods} onDone={() => setEditing(null)} />
  const drop = (f: Food) => run(async () => { await setDeleted('foods', [f.id], true); undo.show({ text: `Deleted ${f.name}`, undo: () => setDeleted('foods', [f.id], false) }) })
  return (
    <div className="space-y-4">
      {foods.length === 0 && <p>You have no saved dishes yet. Save the meals you eat often, so you can add them quickly.</p>}
      <ul className="divide-y divide-line">
        {[...foods].sort((a, b) => a.name.localeCompare(b.name)).map((f) => (
          <li key={f.id} className="flex items-center gap-1 py-2">
            <div className="min-w-0 flex-1"><p className="font-medium break-words">{f.name}</p><p className="text-sm text-soft">{f.portion_label}{f.grams !== null && `, ${f.grams} g`}</p><Amounts kcal={f.kcal} protein={f.protein_g} carbs={f.carbs_g} fat={f.fat_g} /></div>
            <IconButton label={`Edit ${f.name}`} onClick={() => setEditing(f)}><Pencil size={18} /></IconButton>
            <IconButton label={`Delete ${f.name}`} disabled={busy} onClick={() => void drop(f)}><Trash2 size={18} /></IconButton>
          </li>
        ))}
      </ul>
      {error && <Notice tone="bad">{error}</Notice>}
      <UndoBar undo={undo} />
      <Button look="main" className="w-full" onClick={() => setEditing('new')}><Plus size={18} />Add a dish</Button>
    </div>
  )
}
export const MyDishes = ({ foods, open, onClose }: { foods: Food[]; open: boolean; onClose: () => void }) => <Sheet title="My dishes" open={open} onClose={onClose}><Body foods={foods} /></Sheet>
