import { Field } from '@/ui/kit'
import type { DishText } from './logic'

type Props = { value: DishText; onChange: (v: DishText) => void; portion: boolean }
export function DishFields({ value, onChange, portion }: Props) {
  const input = (key: keyof DishText) => ({ value: value[key], onChange: (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value }) })
  return (
    <>
      <Field label="Name" autoComplete="off" maxLength={100} {...input('name')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calories (kcal)" inputMode="decimal" autoComplete="off" {...input('kcal')} />
        <Field label="Protein (g)" inputMode="decimal" autoComplete="off" {...input('protein')} />
        <Field label="Carbs (g)" inputMode="decimal" autoComplete="off" placeholder="Optional" {...input('carbs')} />
        <Field label="Fat (g)" inputMode="decimal" autoComplete="off" placeholder="Optional" {...input('fat')} />
      </div>
      {portion && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Portion" autoComplete="off" maxLength={60} placeholder="1 plate" {...input('portion')} />
          <Field label="Grams (optional)" inputMode="decimal" autoComplete="off" {...input('grams')} />
        </div>
      )}
    </>
  )
}
