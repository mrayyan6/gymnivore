import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Image } from 'lucide-react'
import type { Equipment } from '@/data/types'
import { DEMO_SITE } from '@/lib/account'
import { db } from '@/lib/db'
import { Button, Notice } from '@/ui/kit'
import { bucket } from './bucket'
import { loadPhoto } from './photos'
import { useObjectUrl } from './usePhoto'

function PhotoInput({ label, camera, disabled, onPick }: { label: string; camera?: boolean; disabled?: boolean; onPick: (file: File) => void }) {
  const Icon = camera ? Camera : Image
  return (
    <label className="relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-card px-2 text-center font-semibold active:opacity-80 has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
      <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} disabled={disabled} className="sr-only"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onPick(file) }} />
      <Icon size={18} aria-hidden className="shrink-0" />{label}
    </label>
  )
}
export const PhotoInputs = (p: { disabled?: boolean; onPick: (file: File) => void }) => (
  <div className="grid grid-cols-2 gap-2"><PhotoInput label="Take a photo" camera {...p} /><PhotoInput label="Choose a photo" {...p} /></div>
)

const NOTE = 'photo-note'
/** undefined while loading. The food screen uses the same key, so the note shows once in the whole app. */
export const useNoteSeen = () => useLiveQuery(async () => (await db().meta.get(NOTE))?.value === true)
export const PhotoNote = () => (
  <Notice>
    <span className="mb-2 block">{DEMO_SITE ? 'In this demo the photo stays in your browser.' : "Photos go to Google's free AI, or to Groq when Google is busy. Google may use them to improve its products, and people there may see them. Keep faces and private things out of the picture."}</span>
    <Button onClick={() => void db().meta.put({ key: NOTE, value: true })}>OK</Button>
  </Notice>
)

export function PhotoPreview({ photo, alt }: { photo: Blob; alt: string }) {
  const url = useObjectUrl(photo)
  return <div className="flex h-52 items-center justify-center overflow-hidden rounded-2xl bg-sunk">{url && <img src={url} alt={alt} className="size-full object-contain" />}</div>
}

/** The saved photo of a machine. The small one shows nothing when it cannot be loaded. */
export function MachinePhoto({ item: { name, photo_path, updated_at }, small }: { item: Equipment; small?: boolean }) {
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [missing, setMissing] = useState(false)
  const url = useObjectUrl(photo)
  useEffect(() => {
    let open = true
    setMissing(false)
    if (!photo_path) setPhoto(null)
    void loadPhoto({ photo_path, updated_at }, bucket, (b) => { if (open) setPhoto(b) }).catch(() => false).then((ok) => { if (open && !ok) setMissing(true) })
    return () => { open = false }
  }, [photo_path, updated_at])
  if (!photo_path) return null
  if (small) return url && <img src={url} alt="" className="size-14 shrink-0 rounded-2xl bg-sunk object-cover" />
  if (photo) return <PhotoPreview photo={photo} alt={`Your photo of ${name}`} />
  return <p role="status" className="text-soft">{missing ? 'The photo could not be loaded. It needs internet the first time.' : 'Loading the photo.'}</p>
}
