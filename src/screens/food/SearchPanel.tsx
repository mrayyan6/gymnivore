import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { BUILT_IN_FOODS, STANDARD_NOTE } from '@/data/foods'
import { Button, Field, Notice } from '@/ui/kit'
import { PER_100 } from './barcode'
import { draftFrom, fromBuiltIn, fromDish, hasOilChoice, OILS, parseNumber, QUICK_PORTIONS, search, whole, type Oil, type QuickPortion, type Serving } from './logic'
import { Amounts, Choices, useSave } from './parts'
import type { SourceProps } from './sources'

const BUILT_IN = BUILT_IN_FOODS.map(fromBuiltIn)
const DISHES = BUILT_IN.filter((s) => s.kind === 'dish')
const EVERYDAY = BUILT_IN.filter((s) => s.kind !== 'dish')

function FoodList({ title, note, foods, onPick }: { title: string; note?: string; foods: Serving[]; onPick: (s: Serving) => void }) {
  if (!foods.length) return null
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      {note && <p className="text-sm text-soft">{note}</p>}
      <ul className="mt-1 divide-y divide-line">
        {foods.map((s) => (
          <li key={s.key}>
            <button type="button" onClick={() => onPick(s)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left">
              <span className="min-w-0 break-words"><span className="block font-medium">{s.name}</span><span className="block text-sm text-soft">{s.portion}</span></span>
              <span className="shrink-0 text-right font-num text-lg font-semibold tabular-nums">{whole(s.kcal)} <span className="text-sm font-normal text-soft">kcal</span><span className="block text-sm font-normal text-soft">{whole(s.protein)} g protein</span></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

type Portion = QuickPortion | 'exact' | 'grams'
const PORTIONS: { id: Portion; label: string }[] = [...QUICK_PORTIONS, { id: 'exact', label: 'Exact' }]

export function PortionStep({ serving, back = 'Back to the list', children, onBack, onAdd }: { serving: Serving; back?: string; children?: ReactNode; onBack: () => void; onAdd: SourceProps['onAdd'] }) {
  const [portion, setPortion] = useState<Portion>(serving.packet && serving.portion === PER_100 ? 'grams' : '1')
  const [typed, setTyped] = useState('')
  const [oil, setOil] = useState<Oil>('normal')
  const { error, busy, run } = useSave()
  const number = parseNumber(typed) ?? NaN
  const quantity = portion === 'grams' ? number / (serving.grams || NaN) : portion === 'exact' ? number : Number(portion)
  const draft = draftFrom(serving, quantity, oil)
  const ready = quantity > 0
  const pick = (id: Portion) => { setPortion(id); setTyped('') }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(() => onAdd([draft])) }}>
      <Button look="quiet" className="-ml-4" onClick={onBack}><ArrowLeft size={18} />{back}</Button>
      <div><h3 className="text-lg font-semibold break-words">{serving.name}</h3><p className="text-soft">1 portion is {serving.portion}{serving.grams !== null && serving.portion !== PER_100 && `, ${whole(serving.grams)} g`}</p></div>
      <div className="space-y-2">
        <p className="font-medium">How much</p>
        <Choices label="How much" options={serving.grams ? [...PORTIONS, { id: 'grams', label: 'Grams' }] : PORTIONS} value={portion} onChange={pick} />
        {portion === 'exact' && <Field label="Number of portions" inputMode="decimal" placeholder="For example 3 or 0.75" value={typed} onChange={(e) => setTyped(e.target.value)} />}
        {portion === 'grams' && <Field label="Grams" inputMode="decimal" placeholder={`For example ${whole(serving.grams ?? 100)}`} value={typed} onChange={(e) => setTyped(e.target.value)} />}
      </div>
      {hasOilChoice(serving) && (
        <div className="space-y-2">
          <p className="font-medium">Oil or ghee</p>
          <Choices label="Oil or ghee" options={OILS} value={oil} onChange={setOil} />
          <p className="text-sm text-soft">Light takes off up to 120 kcal per portion, heavy adds 120.</p>
        </div>
      )}
      <p>{ready ? <Amounts kcal={draft.kcal} protein={draft.protein_g} carbs={draft.carbs_g} fat={draft.fat_g} big /> : <span className="text-soft">Type an amount to see the calories.</span>}</p>
      {children}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="main" type="submit" disabled={busy || !ready} className="w-full">Add this food</Button>
    </form>
  )
}

export function SearchPanel({ foods, onAdd, goTo }: SourceProps) {
  const [text, setText] = useState('')
  const [chosen, setChosen] = useState<Serving | null>(null)
  const mine = useMemo(() => foods.map(fromDish).sort((a, b) => a.name.localeCompare(b.name)), [foods])
  if (chosen) return <PortionStep serving={chosen} onBack={() => setChosen(null)} onAdd={onAdd} />

  const groups = [
    { title: 'My dishes', foods: search(mine, text) },
    { title: 'Cooked dishes', note: STANDARD_NOTE, foods: search(DISHES, text) },
    { title: 'Everyday foods', note: STANDARD_NOTE, foods: search(EVERYDAY, text) },
  ]
  return (
    <div className="space-y-4">
      <Field label="Search foods" type="search" enterKeyHint="search" autoComplete="off" placeholder="For example rice or chicken" value={text} onChange={(e) => setText(e.target.value)} />
      {groups.map((g) => <FoodList key={g.title} {...g} onPick={setChosen} />)}
      {groups.every((g) => !g.foods.length) && <div className="space-y-3"><p>No food matches that search.</p><Button onClick={() => goTo('manual')}>Type it in instead</Button></div>}
    </div>
  )
}
