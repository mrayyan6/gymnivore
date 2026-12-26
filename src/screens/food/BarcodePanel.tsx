import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Image } from 'lucide-react'
import { Check } from '@/screens/plan/controls'
import { Button, Field, Notice } from '@/ui/kit'
import { lookUp, readCode, type Lookup } from './barcode'
import { fromDish, nameTaken, type Serving } from './logic'
import { ManualPanel } from './ManualPanel'
import { useLatest } from './parts'
import { PickButton } from './PhotoPicker'
import { createReader, startCamera, type CameraProblem } from './scanner'
import { PortionStep } from './SearchPanel'
import type { SourceProps } from './sources'
import { addDish } from './store'

const EVERY = 200

/** Looks through the camera until it sees a barcode. The camera stops when this is closed. */
function Camera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'starting' | 'looking' | CameraProblem>('starting')
  useEffect(() => {
    let over = false, timer = 0, stop = () => {}
    const run = async () => {
      const [camera, read] = await Promise.all([startCamera(video.current!), createReader().catch(() => null)])
      if (typeof camera === 'string') { if (!over) setState(camera); return }
      stop = camera.stop
      if (over) return stop()
      if (!read) { stop(); return setState('none') }
      setState('looking')
      const look = async () => {
        const code = video.current && !over ? await read(video.current).catch(() => null) : null
        if (over) return
        if (code) { over = true; stop(); return onCode(code) }
        timer = window.setTimeout(() => void look(), EVERY)
      }
      void look()
    }
    void run()
    return () => { over = true; clearTimeout(timer); stop() }
  }, [onCode])
  if (state === 'refused') return <Notice tone="warn">Gym Coach may not use the camera. Allow it in the settings of your phone, or type the number below.</Notice>
  if (state === 'none') return <Notice tone="warn">The camera did not start. Take a photo of the barcode, or type the number below.</Notice>
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
      <video ref={video} muted playsInline aria-label="Camera" className="block h-56 w-full object-cover" />
      <span aria-hidden className="absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-2xl border-2 border-main" />
      <p role="status" className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-sm text-white">{state === 'starting' ? 'Starting the camera' : 'Hold the barcode inside the box'}</p>
    </div>
  )
}

type Step = { at: 'scan'; problem?: string } | { at: 'busy' } | { at: 'mine'; serving: Serving } | { at: 'done'; code: string; result: Lookup }

export function BarcodePanel({ foods, onAdd }: SourceProps) {
  const [step, setStep] = useState<Step>({ at: 'scan' })
  const [typed, setTyped] = useState('')
  const [keep, setKeep] = useState(true)
  const next = useLatest()

  const use = useCallback(async (code: string) => {
    const mine = foods.find((f) => f.barcode === code)
    if (mine) return setStep({ at: 'mine', serving: fromDish(mine) })
    const current = next(); setStep({ at: 'busy' })
    const result = await lookUp(code)
    if (current()) setStep({ at: 'done', code, result })
  }, [foods, next])
  const fromPhoto = async (file: File) => {
    const current = next(); setStep({ at: 'busy' })
    const code = await createImageBitmap(file).then(async (picture) => { try { return await (await createReader())(picture) } finally { picture.close() } }).catch(() => null)
    if (!current()) return
    if (code) void use(code); else setStep({ at: 'scan', problem: 'There is no barcode the app can read in that photo. Go closer, or type the number.' })
  }
  const again = () => { setTyped(''); setStep({ at: 'scan' }) }
  const back = <Button look="quiet" className="-ml-4" onClick={again}><ArrowLeft size={18} />Scan something else</Button>

  if (step.at === 'busy') return <p role="status" className="py-6 text-center text-soft">Looking it up</p>
  if (step.at === 'mine') return <PortionStep serving={step.serving} back="Scan something else" onBack={again} onAdd={onAdd} />
  if (step.at === 'done' && step.result.at === 'found') {
    const { serving, odd } = step.result.product
    const add: SourceProps['onAdd'] = async (drafts, ids) => {
      const name = nameTaken(foods, serving.name) ? `${serving.name.slice(0, 90)} (${step.code.slice(-4)})` : serving.name
      const id = keep && !nameTaken(foods, name) ? await addDish({ name, portion_label: serving.portion, grams: serving.grams, kcal: serving.kcal, protein_g: serving.protein, carbs_g: serving.carbs, fat_g: serving.fat, barcode: step.code }) : null
      await onAdd(drafts.map((d) => ({ ...d, food_id: id })), ids)
    }
    return (
      <PortionStep serving={serving} back="Scan something else" onBack={again} onAdd={add}>
        {odd ? <Notice tone="warn">These numbers do not fit together. Compare them with the packet, or type them in yourself.</Notice> : <p className="text-sm text-soft">Volunteers typed these numbers in, so compare them with the packet once.</p>}
        <Check checked={keep} onChange={setKeep}>Remember it, so it also works without internet</Check>
        <p className="text-xs text-soft">Product values: Open Food Facts, ODbL</p>
      </PortionStep>
    )
  }
  if (step.at === 'done') return (
    <div className="space-y-4">
      {back}
      <Notice tone="warn">{step.result.at === 'failed' ? 'The product list could not be reached.' : 'This product is not in the list yet, or its calories are missing.'} Type in the numbers for one portion from the packet. Gym Coach remembers them for the next scan.</Notice>
      <ManualPanel foods={foods} onAdd={onAdd} barcode={step.code} name={step.result.at === 'unknown' ? step.result.name : ''} />
    </div>
  )
  const code = readCode(typed)
  return (
    <div className="space-y-4">
      <Camera onCode={use} />
      {step.problem && <Notice tone="bad">{step.problem}</Notice>}
      <div className="grid"><PickButton label="Use a photo of the barcode" icon={Image} onPick={(f) => void fromPhoto(f)} /></div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (code) void use(code) }}>
        <Field label="Or type the number under it" inputMode="numeric" autoComplete="off" maxLength={18} value={typed} onChange={(e) => setTyped(e.target.value)} hint={typed.replace(/\s/g, '').length >= 13 && !code ? 'One of the digits is not right.' : undefined} />
        <Button type="submit" className="w-full" disabled={!code}>Look it up</Button>
      </form>
    </div>
  )
}
