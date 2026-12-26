import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { muscleLabel } from '@/data/exercises'
import type { Muscle } from '@/data/types'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

type Look = 'main' | 'plain' | 'quiet' | 'danger'
const LOOKS: Record<Look, string> = {
  main: 'bg-main text-on-main', plain: 'bg-card border border-line text-ink', quiet: 'text-accent', danger: 'bg-card border border-bad text-bad',
}
/** At least 44 px tall, so it is easy to hit between sets. */
export function Button({ look = 'plain', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) {
  return <button type="button" {...p} className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 font-semibold active:opacity-80 disabled:opacity-50', LOOKS[look], className)} />
}
export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('inline-flex size-11 shrink-0 items-center justify-center rounded-2xl text-ink active:bg-sunk disabled:opacity-40', className)} />
}
/** The colours of one muscle, for the classes tint and fill */
export const plate = (muscle: Muscle) => ({ '--m': `var(--${muscle})`, '--f': `var(--fill-${muscle})` }) as CSSProperties
export function Page({ title, sub, action, glow = 'back', children }: { title: string; sub?: ReactNode; action?: ReactNode; /** Colour of the light behind the top */ glow?: Muscle; children: ReactNode }) {
  return (
    <main className="glow mx-auto w-full max-w-3xl px-4 pt-3 pb-8" style={{ '--glow-colour': `var(--${glow})` } as CSSProperties}>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-3xl leading-tight font-bold text-balance">{title}</h1>{sub && <p className="text-soft">{sub}</p>}</div>
        {action}
      </header>
      {children}
    </main>
  )
}
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <section className={cx('rounded-3xl border border-line bg-card p-4', className)}>{children}</section>
export function Field({ label, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <input {...p} className={cx('min-h-11 w-full rounded-2xl border border-line bg-bg px-3 text-ink placeholder:text-soft', p.className)} />
      {hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}
    </label>
  )
}
/** Big plus and minus for weights and reps. The number can also be typed. */
export function Stepper({ label, value, step = 1, min = 0, max = 1000, unit, onChange }: { label: string; value: number; step?: number; min?: number; max?: number; unit?: string; onChange: (n: number) => void }) {
  /** What is being typed, kept as text so 7.5 can be entered one key at a time */
  const [typed, setTyped] = useState<string | null>(null)
  const fit = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100))
  const set = (n: number) => { setTyped(null); onChange(fit(n)) }
  const type = (text: string) => {
    if (!/^\d*[.,]?\d*$/.test(text)) return
    setTyped(text)
    const n = Number(text.replace(',', '.'))
    if (/\d/.test(text) && n === fit(n)) onChange(n)
  }
  const finish = () => { const n = Number((typed ?? '').replace(',', '.')); if (typed && /\d/.test(typed)) set(n); else setTyped(null) }
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1 block text-sm text-soft">{label}{unit && ` (${unit})`}</span>
      <div className="flex items-center rounded-2xl border border-line bg-bg">
        <IconButton label={`Less ${label.toLowerCase()}`} onClick={() => set(value - step)}><Minus size={18} /></IconButton>
        <input aria-label={label} inputMode="decimal" className="w-full min-w-0 bg-transparent text-center font-num text-2xl font-semibold tabular-nums" value={typed ?? String(value)}
          onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={finish} />
        <IconButton label={`More ${label.toLowerCase()}`} onClick={() => set(value + step)}><Plus size={18} /></IconButton>
      </div>
    </div>
  )
}
export const MUSCLE_TEXT: Record<Muscle, string> = { chest: 'text-chest', back: 'text-back', shoulders: 'text-shoulders', biceps: 'text-biceps', triceps: 'text-triceps', forearms: 'text-forearms', abs: 'text-abs', legs: 'text-legs' }
export const MUSCLE_BG: Record<Muscle, string> = { chest: 'bg-chest', back: 'bg-back', shoulders: 'bg-shoulders', biceps: 'bg-biceps', triceps: 'bg-triceps', forearms: 'bg-forearms', abs: 'bg-abs', legs: 'bg-legs' }
/** A small weight plate in the muscle's colour. Always shown next to its name. */
export const Plate = ({ muscle, size = 14 }: { muscle: Muscle; size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 20 20" className={cx('shrink-0', MUSCLE_TEXT[muscle])}><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="6" /></svg>
)
export const MuscleTag = ({ muscle }: { muscle: Muscle }) => <span className="inline-flex items-center gap-1.5 text-sm"><Plate muscle={muscle} size={12} />{muscleLabel(muscle)}</span>
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-label={title}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-card p-0 text-ink backdrop:bg-black/60 sm:m-auto sm:max-w-lg sm:rounded-3xl">
      {open && (
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-xl font-bold">{title}</h2><IconButton label="Close" onClick={onClose}><X size={20} /></IconButton></div>
          {children}
        </div>
      )}
    </dialog>
  )
}
export const Notice = ({ tone = 'soft', children }: { tone?: 'soft' | 'good' | 'warn' | 'bad'; children: ReactNode }) => (
  <p role={tone === 'bad' ? 'alert' : 'status'} className={cx('rounded-2xl border px-3 py-2', { soft: 'border-line bg-sunk', good: 'border-good text-good', warn: 'border-warn text-warn', bad: 'border-bad text-bad' }[tone])}>{children}</p>
)

/** A ring that fills up clockwise. `value` goes from 0 to 1, and `edge` draws a thin line around a colour that is hard to see. */
export function Ring({ value, colour, size, width = 10, edge, children }: { value: number; colour: string; size: number; width?: number; edge?: string; children?: ReactNode }) {
  const r = 50 - width / 2, round = 2 * Math.PI * r, full = Math.min(1, Math.max(0, value)) * round
  const line = (stroke: string, w: number) => <circle cx="50" cy="50" r={r} style={{ stroke, strokeWidth: w, strokeLinecap: 'round' }} strokeDasharray={`${full} ${round}`} transform="rotate(-90 50 50)" />
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg aria-hidden viewBox="0 0 100 100" className="block size-full" fill="none">
        <circle cx="50" cy="50" r={r} style={{ stroke: 'var(--track)', strokeWidth: width }} />
        {full > 0 && edge && line(edge, width)}
        {full > 0 && line(colour, edge ? width - 1.6 : width)}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">{children}</div>
    </div>
  )
}
export function Bar({ value, colour }: { value: number; colour: string }) {
  return <div aria-hidden className="h-2 overflow-hidden rounded-full bg-track"><div className="h-full rounded-full" style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%`, background: colour }} /></div>
}
