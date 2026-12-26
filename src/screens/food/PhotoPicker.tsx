import { useEffect, useState } from 'react'
import { Camera, Image, Trash2 } from 'lucide-react'
import { shrinkPhoto } from '@/ai/photo'
import { Button, cx, Notice } from '@/ui/kit'
import { useLatest } from './parts'

export function PickButton({ label, icon: Icon, capture, main, onPick }: { label: string; icon: typeof Camera; capture?: 'environment'; main?: boolean; onPick: (file: File) => void }) {
  return (
    <label className={cx('relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-2 text-center font-semibold active:opacity-80 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent', main ? 'min-h-20 border-main bg-main text-xl text-on-main' : 'min-h-11 border-line bg-card')}>
      <Icon aria-hidden size={main ? 28 : 18} className="shrink-0" />{label}
      <input type="file" accept="image/*" capture={capture} className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onPick(file) }} />
    </label>
  )
}

/** Holds a small copy of the photo in memory only, as base64 JPEG. Can start with a photo that was already taken. */
export function usePhoto(first?: File) {
  const [photo, setPhoto] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'preparing' | 'failed'>('idle')
  const next = useLatest()
  const pick = async (file: File) => {
    const current = next(); setState('preparing')
    const base64 = await shrinkPhoto(file).then((p) => p.base64, () => null)
    if (!current()) return
    setState(base64 ? 'idle' : 'failed')
    if (base64) setPhoto(base64)
  }
  useEffect(() => { if (first) void pick(first) }, [first])
  return { photo, state, pick, remove: () => setPhoto(null) }
}

export function PhotoPicker({ photo, state, pick, remove }: ReturnType<typeof usePhoto>) {
  if (photo) return (
    <div className="flex items-center gap-3">
      <img src={`data:image/jpeg;base64,${photo}`} alt="The food photo you chose" className="size-24 shrink-0 rounded-2xl border border-line object-cover" />
      <Button onClick={remove}><Trash2 size={18} />Remove photo</Button>
    </div>
  )
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <PickButton label="Take a photo" icon={Camera} capture="environment" onPick={(f) => void pick(f)} />
        <PickButton label="Choose a photo" icon={Image} onPick={(f) => void pick(f)} />
      </div>
      {state === 'preparing' && <Notice>Preparing the photo.</Notice>}
      {state === 'failed' && <Notice tone="bad">The app could not read that photo. Try another one, or describe what you ate.</Notice>}
    </div>
  )
}
