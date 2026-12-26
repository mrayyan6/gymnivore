import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { MUSCLES } from '@/data/exercises'
import type { Muscle } from '@/data/types'
import { cx, Plate } from '@/ui/kit'

/** Pick one of a few options, all visible. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{label}</legend>
      <div className="flex overflow-hidden rounded-2xl border border-line">
        {options.map((o) => (
          <label key={o.value} className={cx('flex min-h-11 flex-1 cursor-pointer items-center justify-center border-l border-line px-2 text-center font-medium first:border-l-0 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent', value === o.value ? 'bg-main text-on-main' : 'bg-card')}>
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Muscle buttons. With max reached, the others wait until one is switched off. */
export function MusclePicker({ label, hint, value, max = MUSCLES.length, onChange }: { label: string; hint?: string; value: Muscle[]; max?: number; onChange: (v: Muscle[]) => void }) {
  const tap = (m: Muscle) => onChange(value.includes(m) ? value.filter((x) => x !== m) : max === 1 ? [m] : [...value, m])
  return (
    <div role="group" aria-label={label}>
      <p className="font-medium">{label}</p>
      {hint && <p className="text-sm text-soft">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {MUSCLES.map((m) => {
          const on = value.includes(m.id)
          return (
            <button key={m.id} type="button" aria-pressed={on} disabled={!on && max > 1 && value.length >= max} onClick={() => tap(m.id)}
              className={cx('inline-flex min-h-11 items-center gap-2 rounded-2xl border px-3 font-medium disabled:opacity-40', on ? 'border-ink bg-sunk' : 'border-line bg-card')}>
              <Plate muscle={m.id} />{m.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Select({ label, hideLabel, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hideLabel?: boolean; children: ReactNode }) {
  return (
    <label className={cx('block', className)}>
      <span className={hideLabel ? 'sr-only' : 'mb-1 block font-medium'}>{label}</span>
      <select {...p} className="min-h-11 w-full rounded-2xl border border-line bg-bg px-3 text-ink">{children}</select>
    </label>
  )
}

export function Check({ checked, disabled, onChange, children }: { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-center gap-3', disabled && 'opacity-50')}>
      <input type="checkbox" className="size-5 shrink-0 accent-(--main)" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  )
}

export function TextArea({ label, hint, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <textarea rows={3} {...p} className="block w-full rounded-2xl border border-line bg-bg px-3 py-2 text-ink placeholder:text-soft" />
      {hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}
    </label>
  )
}
