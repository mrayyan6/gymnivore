import { cx } from '@/ui/kit'

/** Two or three views of the same thing, one shown at a time. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mb-4 flex rounded-2xl bg-sunk p-1">
      {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={cx('min-h-11 flex-1 rounded-md px-2 font-medium', o.id === value ? 'bg-card text-ink' : 'text-soft')}>{o.label}</button>)}
    </div>
  )
}
