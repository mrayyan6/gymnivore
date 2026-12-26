import { useEffect, useRef, useState } from 'react'
import type { Equipment } from '@/data/types'
import { change, remove } from '@/lib/db'
import { useAction } from '@/screens/plan/useAction'
import { Button, Field, Notice } from '@/ui/kit'
import { bucket } from './bucket'
import { ExerciseTicks } from './ExerciseTicks'
import { lostWithout, NAME_MAX, NOTE_MAX, OTHER, typeLabel } from './gym'
import { MachinePhoto, PhotoInputs, PhotoPreview } from './PhotoParts'
import { dropPhoto, keepPhoto } from './photos'
import { useNoStorage, usePhoto } from './usePhoto'

export function EditEquipment({ item, equipment, plannedIds, onClose }: { item: Equipment; equipment: Equipment[]; plannedIds: string[]; onClose: () => void }) {
  const [name, setName] = useState(item.name)
  const [note, setNote] = useState(item.note)
  const [ticks, setTicks] = useState(item.exercise_ids)
  const [removing, setRemoving] = useState(false)
  const [photoOff, setPhotoOff] = useState(false)
  const [notKept, setNotKept] = useState(false)
  const picked = usePhoto()
  const noStorage = useNoStorage()
  const { busy, error, run } = useAction()
  const open = useRef(true)
  useEffect(() => { open.current = true; return () => { open.current = false } }, [])
  const lost = lostWithout(item.id, equipment, plannedIds)
  const old = item.photo_path

  const saveAll = async () => {
    let kept = true
    setNotKept(false)
    const saved = await run(async () => {
      await change('equipment', item.id, { name: name.trim(), note: note.trim(), exercise_ids: ticks, ...(photoOff && { photo_path: null }) })
      if (picked.shot) kept = await keepPhoto(item.id, picked.shot.blob, bucket)
      else if (photoOff && old) void dropPhoto(old, bucket).catch(() => {})
    })
    if (!saved || !open.current) return
    if (kept) onClose(); else setNotKept(true)
  }
  const removeAll = async () => {
    if (!(await run(() => remove('equipment', item.id)))) return
    if (old) void dropPhoto(old, bucket).catch(() => {})
    if (open.current) onClose()
  }

  if (removing) return (
    <div className="space-y-3">
      {lost.length > 0
        ? <Notice tone="warn">Your plan needs {item.name} for {lost.map((e) => e.name).join(', ')}. These stay in the plan and are marked as not in your gym until you swap them.</Notice>
        : <p>Nothing in your plan depends on {item.name}. You can add it again later.</p>}
      {old && <p>Its photo is deleted too.</p>}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="danger" className="w-full" disabled={busy} onClick={() => void removeAll()}>Remove {item.name}</Button>
      <Button className="w-full" onClick={() => setRemoving(false)}>Keep it</Button>
    </div>
  )
  return (
    <div className="space-y-4">
      <Field label="Name" value={name} maxLength={NAME_MAX} hint={typeLabel(item.type) ? `Type: ${typeLabel(item.type)}` : undefined} onChange={(e) => setName(e.target.value)} />
      <Field label="Note" value={note} maxLength={NOTE_MAX} placeholder="Seat on 4, second pin" onChange={(e) => setNote(e.target.value)} />
      <div role="group" aria-label="Photo" className="space-y-2">
        <p className="font-medium">Photo</p>
        {picked.shot ? <PhotoPreview photo={picked.shot.blob} alt="The new photo" /> : !photoOff && <MachinePhoto item={item} />}
        {picked.busy && <Notice>Preparing the photo.</Notice>}
        {picked.error && <Notice tone="bad">{picked.error}</Notice>}
        {photoOff && old && !picked.shot && <p className="text-soft">The photo is deleted when you save.</p>}
        {noStorage ? <p className="text-soft">{noStorage}, so a photo cannot be added now.</p> : <PhotoInputs disabled={busy || picked.busy} onPick={(file) => { setNotKept(false); setPhotoOff(false); void picked.pick(file) }} />}
        {(picked.shot || old) && (
          picked.shot || photoOff
            ? <Button look="quiet" className="w-full" disabled={busy} onClick={() => { picked.clear(); setPhotoOff(false) }}>{old ? 'Keep the old photo' : 'Do not add this photo'}</Button>
            : <Button look="quiet" className="w-full" disabled={busy} onClick={() => setPhotoOff(true)}>Delete photo</Button>
        )}
      </div>
      {item.type === OTHER && <ExerciseTicks value={ticks} onChange={setTicks} />}
      {error && <Notice tone="bad">{error}</Notice>}
      {notKept && <Notice tone="bad">Your changes are saved, but the new photo is not{old ? '' : ', and any old one is gone'}. Check your internet and save again.</Notice>}
      <Button look="main" className="w-full" disabled={busy || picked.busy || !name.trim()} onClick={() => void saveAll()}>{busy ? 'Saving' : 'Save'}</Button>
      <Button look="danger" className="w-full" disabled={busy} onClick={() => setRemoving(true)}>Remove from my gym</Button>
    </div>
  )
}
