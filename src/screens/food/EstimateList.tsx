import { useState } from 'react'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import type { Food } from '@/data/types'
import { Check } from '@/screens/plan/controls'
import { Button, Field, IconButton, Notice, Stepper } from '@/ui/kit'
import { countUnknown, listTotals, matchingDish, portionText, rangeText, setAmount, toSave, totals, typeGrams, typeKcal, typeProtein, withDish, type EstimateSource, type Item } from './estimate'
import { QUICK_PORTIONS, whole } from './logic'
import { Amounts, Choices, useSave } from './parts'
import type { SourceProps } from './sources'
import { addDishes } from './store'

const HowMany = ({ item, onChange }: { item: Item; onChange: (i: Item) => void }) => <Stepper label="Portions" step={0.5} min={0.5} max={100} value={item.amount} onChange={(n) => onChange(setAmount(item, n))} />

function Fields({ item, onChange }: { item: Item; onChange: (i: Item) => void }) {
  const number = { inputMode: 'decimal', autoComplete: 'off' } as const
  return (
    <div className="space-y-3">
      <Field label="Name" autoComplete="off" maxLength={100} value={item.name} onChange={(e) => onChange({ ...item, name: e.target.value })} />
      <Field label="Portion" autoComplete="off" maxLength={60} value={item.portion} onChange={(e) => onChange({ ...item, portion: e.target.value })} />
      {item.one.grams === null && !countUnknown(item) && <HowMany item={item} onChange={onChange} />}
      {item.one.grams !== null && <Field label="Grams in total" hint="Changing this also changes the other numbers." {...number} value={item.text.grams} onChange={(e) => onChange(typeGrams(item, e.target.value))} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories (kcal)" {...number} value={item.text.kcal} onChange={(e) => onChange(typeKcal(item, e.target.value))} />
        <Field label="Protein (g)" {...number} value={item.text.protein} onChange={(e) => onChange(typeProtein(item, e.target.value))} />
      </div>
    </div>
  )
}

function DishOffer({ item, foods, onChange }: { item: Item; foods: Food[]; onChange: (i: Item) => void }) {
  const dish = matchingDish(foods, item)
  const { before } = item
  if (before) return (
    <div className="space-y-2">
      {countUnknown(item)
        ? <><Notice tone="warn">The estimate was for {portionText(before)}. Your saved portion is {item.portion}. Set how many you had.</Notice><HowMany item={item} onChange={onChange} /></>
        : <p className="text-sm text-soft">Using the numbers from your saved dish.</p>}
      <Button look="quiet" className="-ml-4" onClick={() => onChange(before)}>Use the estimate instead</Button>
    </div>
  )
  if (!dish) return null
  return (
    <div className="rounded-2xl border border-line bg-sunk px-3 py-2">
      <p>You saved {dish.name}: {whole(dish.kcal)} kcal and {whole(dish.protein_g)} g protein for {dish.portion_label}.</p>
      <Button className="mt-2 w-full" onClick={() => onChange(withDish(item, dish))}>Use my saved numbers</Button>
    </div>
  )
}

function ItemRow({ item, foods, editing, onEdit, onChange, onRemove }: { item: Item; foods: Food[]; editing: boolean; onEdit: () => void; onChange: (i: Item) => void; onRemove: () => void }) {
  const t = totals(item)
  const range = rangeText(t.low, t.high)
  const name = item.name || 'this food'
  return (
    <li className="space-y-3 py-4">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words">{item.name || 'No name'}</p>
          <p className="text-sm break-words text-soft">{portionText(item)}</p>
          <Amounts kcal={t.kcal} protein={t.protein} carbs={t.carbs} fat={t.fat} />
          {range && <p className="text-sm tabular-nums">Likely {range}</p>}
          {item.assumption && !item.foodId && <p className="text-sm break-words text-soft">Assumes: {item.assumption}</p>}
        </div>
        <IconButton label={`Edit ${name}`} aria-expanded={editing} onClick={onEdit}><Pencil size={18} /></IconButton>
        <IconButton label={`Remove ${name}`} onClick={onRemove}><Trash2 size={18} /></IconButton>
      </div>
      <Choices label={`Portions of ${name}`} oneRow options={QUICK_PORTIONS} value={QUICK_PORTIONS.find((p) => Number(p.id) === item.amount)?.id ?? null} onChange={(id) => onChange(setAmount(item, Number(id)))} />
      <DishOffer item={item} foods={foods} onChange={onChange} />
      {editing && <Fields item={item} onChange={onChange} />}
      {!item.foodId && <Check checked={item.keep} onChange={(keep) => onChange({ ...item, keep })}>Save as my dish</Check>}
    </li>
  )
}

interface Props { items: Item[]; source: EstimateSource; foods: Food[]; back: string; onBack: () => void; onChange: (items: Item[]) => void; onAdd: SourceProps['onAdd'] }
/** The AI's suggestion. Everything can be changed here, and nothing is saved before the button at the end. */
export function EstimateList({ items, source, foods, back, onBack, onChange, onAdd }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const { error, busy, run } = useSave()
  const sum = listTotals(items)
  const add = () => run(async () => {
    const { drafts, dishes } = toSave(items, source, foods)
    await addDishes(dishes)
    await onAdd(drafts, items.map((i) => i.id))
  })
  return (
    <div className="space-y-4">
      <Button look="quiet" className="-ml-4" onClick={onBack}><ArrowLeft size={18} />{back}</Button>
      {items.length > 0 ? <p className="text-soft">These are estimates and can be off by a third or more. Check them before you add them.</p> : <p>There is no food in this list.</p>}
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <ItemRow key={i.id} item={i} foods={foods} editing={editing === i.id} onEdit={() => setEditing(editing === i.id ? null : i.id)}
            onChange={(next) => onChange(items.map((x) => (x.id === next.id ? next : x)))} onRemove={() => onChange(items.filter((x) => x.id !== i.id))} />
        ))}
      </ul>
      {items.length > 1 && <div><p className="text-soft">Total</p><Amounts kcal={sum.kcal} protein={sum.protein} big /></div>}
      {error && <Notice tone="bad">{error}</Notice>}
      {items.length > 0 && <Button look="main" className="w-full" disabled={busy} onClick={() => void add()}>{items.length === 1 ? 'Add this food' : `Add all ${items.length} foods`}</Button>}
    </div>
  )
}
