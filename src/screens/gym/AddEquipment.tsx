import { useEffect, useRef, useState } from 'react'
import { ScanSearch } from 'lucide-react'
import type { EquipmentType } from '@/data/exercises'
import type { Equipment } from '@/data/types'
import { save } from '@/lib/db'
import { Check } from '@/screens/plan/controls'
import { useAction } from '@/screens/plan/useAction'
import { Button, Field, Notice } from '@/ui/kit'
import { bucket } from './bucket'
import { ExerciseTicks } from './ExerciseTicks'
import { exercisesOn, NAME_MAX, OTHER, suggestTypes, typeLabel, TYPES } from './gym'
import { nameFrom, typeAfterRename } from './identify'
import { IdentifyPhoto } from './IdentifyPhoto'
import { PhotoPreview } from './PhotoParts'
import { keepPhoto } from './photos'
import { useNoStorage } from './usePhoto'

const row = (type: string, name: string, exercise_ids: string[] = []) => ({ type, name, note: '', photo_path: null, exercise_ids, confirmed: true })

/** Take a photo, type a name, or tick from the list. */
export function AddEquipment({ equipment, onClose }: { equipment: Equipment[]; onClose: () => void }) {
  const [identifying, setIdentifying] = useState(false)
  const [text, setText] = useState('')
  const [type, setType] = useState<string | null>(null)
  /** The type picked from the photo. It stays on offer whatever the name says. */
  const [guess, setGuess] = useState<EquipmentType | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [keep, setKeep] = useState(true)
  const [ticks, setTicks] = useState<string[]>([])
  const [listed, setListed] = useState<EquipmentType[]>([])
  const [withoutPhoto, setWithoutPhoto] = useState<string | null>(null)
  const { busy, error, run } = useAction()
  const noStorage = useNoStorage()
  const open = useRef(true)
  useEffect(() => { open.current = true; return () => { open.current = false } }, [])

  const name = text.trim()
  const matches = suggestTypes(name)
  const options = [...new Set<string>([...(guess ? [guess] : []), ...matches])]
  const chosen = type ?? (options.length ? null : OTHER)
  const missing = TYPES.filter((t) => !equipment.some((e) => e.type === t))
  const fill = (label: string, picked: EquipmentType | null, shot: Blob) => { setText(label); setGuess(picked); setType(picked); setPhoto(shot); setListed([]); setIdentifying(false) }
  const add = async (rows: ReturnType<typeof row>[]) => {
    let kept = true
    const saved = await run(async () => {
      const [first] = await save('equipment', rows)
      if (photo && keep && !noStorage && rows.length === 1) kept = await keepPhoto(first.id, photo, bucket)
    })
    if (!saved || !open.current) return
    if (kept) onClose(); else setWithoutPhoto(rows[0].name)
  }

  if (withoutPhoto) return (
    <div className="space-y-4">
      <Notice tone="warn">{withoutPhoto} is saved, but without the photo. You can add the photo later with Edit.</Notice>
      <Button look="main" className="w-full" onClick={onClose}>Done</Button>
    </div>
  )
  if (identifying) return (
    <IdentifyPhoto equipment={equipment} onBack={() => setIdentifying(false)}
      onChoose={(g, label, shot) => fill(nameFrom(label, typeLabel(g.type) ?? ''), g.type, shot)} onNone={(label, shot) => fill(nameFrom(label), null, shot)} />
  )

  const photoPart = photo && (
    <div>
      <PhotoPreview photo={photo} alt="The photo you picked" />
      {noStorage ? <p className="mt-2 text-soft">{noStorage}, so this will be saved without the photo.</p> : <Check checked={keep} onChange={setKeep}>Keep this photo with the machine</Check>}
    </div>
  )
  return (
    <div className="space-y-4">
      <Button className="w-full" disabled={busy} onClick={() => setIdentifying(true)}><ScanSearch size={18} aria-hidden />{photo ? 'Try another photo' : 'Identify by photo'}</Button>
      <Field label="Type a name" value={text} maxLength={NAME_MAX} placeholder="Pec deck" onChange={(e) => { setText(e.target.value); setType(typeAfterRename(guess, type, e.target.value)) }} />
      {name || guess ? (
        <>
          {options.length > 0 && (
            <fieldset>
              <legend className="font-medium">Which one is it?</legend>
              {[...options, OTHER].map((t) => (
                <label key={t} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-line py-2">
                  <input type="radio" name="equipment-type" className="size-5 shrink-0 accent-(--main)" checked={type === t} onChange={() => setType(t)} />
                  <span>
                    <span className="block font-medium">{typeLabel(t) ?? 'Something else'}</span>
                    {t !== OTHER && <span className="block text-sm text-soft">{exercisesOn({ type: t, exercise_ids: [] }).map((e) => e.name).join(', ')}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {chosen === OTHER && <ExerciseTicks value={ticks} onChange={setTicks} />}
          {photoPart}
          {error && <Notice tone="bad">{error}</Notice>}
          <Button look="main" className="w-full" disabled={busy || !name || !chosen || (chosen === OTHER && !ticks.length)} onClick={() => chosen && void add([row(chosen, name, chosen === OTHER ? ticks : [])])}>{busy ? 'Saving' : <span className="min-w-0 wrap-anywhere">Add {name}</span>}</Button>
        </>
      ) : (
        <>
          <fieldset>
            <legend className="font-medium">Or tick what your gym has</legend>
            {missing.map((t) => <Check key={t} checked={listed.includes(t)} onChange={(on) => setListed(on ? [...listed, t] : listed.filter((x) => x !== t))}>{typeLabel(t)}</Check>)}
            {!missing.length && <p className="text-soft">Your gym already has everything on this list.</p>}
          </fieldset>
          {listed.length === 1 && photoPart}
          {error && <Notice tone="bad">{error}</Notice>}
          {missing.length > 0 && <Button look="main" className="w-full" disabled={busy || !listed.length} onClick={() => void add(listed.map((t) => row(t, typeLabel(t) ?? t)))}>{busy ? 'Saving' : listed.length ? `Add ${listed.length} to my gym` : 'Add to my gym'}</Button>}
        </>
      )}
    </div>
  )
}
