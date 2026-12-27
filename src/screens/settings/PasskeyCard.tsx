import { useCallback, useEffect, useState } from 'react'
import { Fingerprint, Trash2 } from 'lucide-react'
import { DEMO } from '@/lib/account'
import { formatDate, toDate } from '@/lib/dates'
import { canUsePasskey, listPasskeys, passkeyProblem, type SavedPasskey } from '@/lib/passkey'
import { supabase } from '@/lib/supabase'
import { Button, Card, IconButton, Notice, Sheet } from '@/ui/kit'

/** Adds and removes fingerprint sign in. The authenticator code stays as the way back in. */
export default function PasskeyCard() {
  const [saved, setSaved] = useState<SavedPasskey[] | null>(null)
  const [note, setNote] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<SavedPasskey | null>(null)
  const load = useCallback(async () => { if (!DEMO && navigator.onLine) setSaved(await listPasskeys()) }, [])
  useEffect(() => { void load() }, [load])
  if (DEMO) return null

  const run = async (work: () => Promise<{ error: { name?: string; message?: string; code?: string } | null }>, done: string) => {
    setBusy(true); setNote(null)
    const { error } = await work().catch((e: unknown) => ({ error: e as { name?: string; message?: string } }))
    const text = error ? passkeyProblem(error) : done
    if (text) setNote({ tone: error ? 'bad' : 'good', text })
    await load(); setBusy(false)
  }
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-bold">Fingerprint sign in</h2>
      <p className="text-soft">Sign in with your fingerprint or face, with no password and no code. Keep your authenticator app too, in case you lose your phone.</p>
      {saved && saved.length > 0 && (
        <ul className="divide-y divide-line">
          {saved.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1"><span className="block font-medium break-words">{p.name}</span><span className="text-sm text-soft">Added {formatDate(toDate(new Date(p.added)), { day: 'numeric', month: 'long', year: 'numeric' })}</span></span>
              <IconButton label={`Remove ${p.name}`} disabled={busy} onClick={() => setRemoving(p)}><Trash2 size={18} /></IconButton>
            </li>
          ))}
        </ul>
      )}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      {canUsePasskey()
        ? <Button look={saved?.length ? 'plain' : 'main'} className="w-full" disabled={busy} onClick={() => void run(() => supabase.auth.registerPasskey(), 'Done. Next time, tap Use fingerprint on the sign in screen.')}><Fingerprint size={18} />{busy ? 'Waiting for your phone' : 'Add this device'}</Button>
        : <p className="text-soft">This browser does not support fingerprint sign in.</p>}
      <Sheet title="Remove this fingerprint?" open={removing != null} onClose={() => setRemoving(null)}>
        <div className="space-y-3">
          <p>It can no longer sign in to Gymnivore. You can still use your password and 6 digit code.</p>
          <Button look="danger" className="w-full" onClick={() => { const p = removing; setRemoving(null); if (p) void run(() => supabase.auth.passkey.delete({ passkeyId: p.id }), 'Removed.') }}>Remove</Button>
          <Button className="w-full" onClick={() => setRemoving(null)}>Keep it</Button>
        </div>
      </Sheet>
    </Card>
  )
}
