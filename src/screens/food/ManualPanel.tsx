import { useState } from 'react'
import { Button, Notice } from '@/ui/kit'
import { DishFields } from './DishFields'
import { dishFrom, EMPTY_DISH, InputError, manualDraft, nameTaken } from './logic'
import { useSave } from './parts'
import type { SourceProps } from './sources'
import { addDish } from './store'

/** With a barcode, the food is always kept, so the next scan finds it. */
export function ManualPanel({ foods, onAdd, barcode, name = '' }: Pick<SourceProps, 'foods' | 'onAdd'> & { barcode?: string; name?: string }) {
  const [text, setText] = useState({ ...EMPTY_DISH, name })
  const [keep, setKeep] = useState(barcode !== undefined)
  const { error, busy, run } = useSave()
  const submit = () => run(async () => {
    const dish = { ...dishFrom(keep ? text : { ...text, portion: '', grams: '' }), barcode: barcode ?? null }
    if (keep && nameTaken(foods, dish.name)) throw new InputError('You already have a dish with this name. Change the name' + (barcode ? '.' : ', or untick "Save as my dish".'))
    await onAdd([manualDraft(dish, keep ? await addDish(dish) : null)])
  })
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DishFields value={text} onChange={setText} portion={keep} />
      {barcode === undefined && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-accent" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Save as my dish</label>}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="main" type="submit" disabled={busy} className="w-full">Add this food</Button>
    </form>
  )
}
