import { useState } from 'react'
import { ExternalLink, Play } from 'lucide-react'
import type { Exercise } from '@/data/exercises'
import type { UserSettings } from '@/data/types'
import { VIDEOS } from '@/data/videos'
import { updateSettings } from '@/lib/useData'
import { Button, Field, Notice } from '@/ui/kit'
import { useOnline } from './useOnline'
import { embedUrl, pickVideo, searchUrl, videoIdFrom, withVideo } from './youtube'

const FAILED = 'That did not save. Try again.'

function LinkForm({ onSave, onCancel }: { onSave: (id: string) => Promise<void>; onCancel?: () => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const submit = async () => {
    const id = videoIdFrom(text)
    if (!id) return setError('That is not a YouTube video link. Open the video, tap Share, copy the link and paste it here.')
    try { await onSave(id) } catch { setError(FAILED) }
  }
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <Field label="Paste a YouTube link" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://youtu.be/..." value={text} onChange={(e) => { setText(e.target.value); setError('') }} />
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex gap-2">{onCancel && <Button onClick={onCancel}>Cancel</Button>}<Button type="submit" disabled={!text.trim()} className="flex-1">Save video</Button></div>
    </form>
  )
}

export function Video({ exercise, videos }: { exercise: Exercise; videos: UserSettings['videos'] }) {
  const online = useOnline()
  const [playing, setPlaying] = useState(false)
  const [changing, setChanging] = useState(false)
  const [removed, setRemoved] = useState<string | null>(null)
  const [error, setError] = useState('')
  const { id, own, by } = pickVideo(videos, VIDEOS, exercise.id)

  const store = async (next: string | null) => { await updateSettings({ videos: withVideo(videos, exercise.id, next) }); setPlaying(false); setChanging(false); setRemoved(next || !own ? null : id); setError('') }
  const tryStore = (next: string | null) => { store(next).catch(() => setError(FAILED)) }
  const offline = <Notice>Video needs internet</Notice>
  const undo = removed && <div role="status" className="flex items-center justify-between gap-3"><span>Your video was removed</span><Button onClick={() => tryStore(removed)}>Undo</Button></div>

  if (id) {
    return (
      <div className="space-y-3">
        {undo}
        {!online ? offline : playing
          ? <iframe className="aspect-video w-full rounded-2xl" src={embedUrl(id)} title={`${exercise.name} video`} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
          : <Button look="main" className="w-full" onClick={() => setPlaying(true)}><Play size={18} />Play video</Button>}
        <p className="text-sm text-soft">{own ? 'Your own video' : `From ${by} on YouTube`}</p>
        {changing ? <LinkForm onSave={store} onCancel={() => setChanging(false)} /> : <div className="flex flex-wrap gap-2"><Button onClick={() => setChanging(true)}>Change video</Button>{own && <Button look="danger" onClick={() => tryStore(null)}>Remove my video</Button>}</div>}
        {error && <Notice tone="bad">{error}</Notice>}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {undo}
      {online ? (
        <>
          <p className="text-soft">No video saved yet. Find one you like, copy its link and paste it below.</p>
          <a href={searchUrl(exercise.name)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline">Search YouTube for {exercise.name.toLowerCase()}<ExternalLink aria-hidden size={16} className="shrink-0" /></a>
        </>
      ) : offline}
      <LinkForm onSave={store} />
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  )
}
