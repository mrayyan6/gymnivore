import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy } from 'lucide-react'
import type { WidgetToken } from '@/data/types'
import { useAccount } from '@/lib/account'
import { formatDate, toDate } from '@/lib/dates'
import { db, remove } from '@/lib/db'
import { useRows } from '@/lib/useData'
import { Choice } from '@/screens/plan/controls'
import { useAction } from '@/screens/plan/useAction'
import { Button, Card, Field, Notice, Sheet } from '@/ui/kit'
import { createToken, LABEL_MAX } from '@/widget/token'
import script from '../../../widgets/scriptable/Gymnivore.js?raw'

type Phone = 'android' | 'iphone'
interface Made { id: string; token: string }
const addedOn = (t: WidgetToken) => formatDate(toDate(new Date(t.updated_at)), { day: 'numeric', month: 'long', year: 'numeric' })

export default function WidgetCard() {
  const tokens = useRows('widget_tokens')
  const [adding, setAdding] = useState(false)
  const [cancelling, setCancelling] = useState<WidgetToken | null>(null)
  if (!tokens) return null
  const list = tokens.toSorted((a, b) => a.label.localeCompare(b.label) || a.updated_at.localeCompare(b.updated_at))
  return (
    <>
      <Card>
        <h2 className="text-lg font-bold">Home screen widget</h2>
        <p className="mb-3 text-soft">Shows today's workout, the next exercise, sets, calories, protein and your goal. Each phone gets its own token, which can only read those items and add steps and workouts from Samsung Health.</p>
        {list.length > 0 && (
          <ul className="mb-3 divide-y divide-line border-y border-line">
            {list.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0"><span className="block font-medium break-words">{t.label}</span><span className="block text-sm text-soft">Added {addedOn(t)}</span></span>
                <Button className="shrink-0" aria-label={`Cancel the token for ${t.label}`} onClick={() => setCancelling(t)}>Cancel</Button>
              </li>
            ))}
          </ul>
        )}
        <Button className="w-full" onClick={() => setAdding(true)}>Add a phone</Button>
      </Card>
      <Sheet title="Add a phone" open={adding} onClose={() => setAdding(false)}><AddPhone onClose={() => setAdding(false)} /></Sheet>
      <Sheet title="Cancel this token?" open={cancelling != null} onClose={() => setCancelling(null)}>{cancelling && <CancelToken token={cancelling} onClose={() => setCancelling(null)} />}</Sheet>
    </>
  )
}

function CancelToken({ token, onClose }: { token: WidgetToken; onClose: () => void }) {
  const { busy, error, run } = useAction()
  const cancel = async () => { if (await run(() => remove('widget_tokens', token.id))) onClose() }
  return (
    <div className="space-y-3">
      <p>The widget on {token.label} stops getting new numbers once this change has synced. It may show the last ones until you remove it. To use it again, make a new token.</p>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button look="danger" className="w-full" disabled={busy} onClick={() => void cancel()}>Cancel the token</Button>
      <Button className="w-full" onClick={onClose}>Keep it</Button>
    </div>
  )
}

/** The token lives only in this part. Closing the sheet forgets it. */
function AddPhone({ onClose }: { onClose: () => void }) {
  const [label, setLabel] = useState('')
  const [phone, setPhone] = useState<Phone>('android')
  const [made, setMade] = useState<Made | null>(null)
  const { busy, error, run } = useAction()
  if (made) return <ShowToken made={made} phone={phone} onClose={onClose} />
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => setMade(await createToken(label))) }}>
      <Choice<Phone> label="Phone" value={phone} onChange={setPhone} options={[{ value: 'android', label: 'Android' }, { value: 'iphone', label: 'iPhone' }]} />
      <Field label="Name" maxLength={LABEL_MAX} autoComplete="off" placeholder="My phone" hint="So you know which one to cancel later." value={label} onChange={(e) => setLabel(e.target.value)} />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" look="main" className="w-full" disabled={busy}>{busy ? 'Making the token' : 'Make a token'}</Button>
      <Button className="w-full" onClick={onClose}>Close</Button>
    </form>
  )
}

const STEPS: Record<Phone, string[]> = {
  android: ['Install the Gymnivore app on the phone.', 'Hold an empty spot on the home screen, tap Widgets and choose Gymnivore.', 'Paste the token and tap Save.'],
  iphone: ['Install Scriptable from the App Store.', 'Copy the script below. In Scriptable, tap the plus sign, paste it and name it Gymnivore.', 'Come back here and copy the token. Run the script once and paste the token.', 'Add a small or medium Scriptable widget to the home screen. Hold it, tap Edit Widget and choose Gymnivore as the script.'],
}

function ShowToken({ made, phone, onClose }: { made: Made; phone: Phone; onClose: () => void }) {
  return (
    <div className="space-y-4">
      <p>Copy this token now. It is shown only once. Anyone who has it can see your widget, so do not share it.</p>
      <p className="rounded-2xl border border-line bg-bg px-3 py-3 font-mono break-all select-all">{made.token}</p>
      <CopyButton look="main" text={made.token} label="Copy the token" failed="Copying did not work. Hold the token to select it, then copy it." />
      <SyncNote id={made.id} />
      <ol className="list-decimal space-y-1 pl-5">{STEPS[phone].map((s) => <li key={s}>{s}</li>)}</ol>
      {phone === 'iphone' && <CopyButton text={script} label="Copy the script" failed="Copying did not work. Try again." />}
      <Button className="w-full" onClick={onClose}>Done</Button>
    </div>
  )
}

const SHOWN_FOR = 3000
function CopyButton({ text, label, failed, look }: { text: string; label: string; failed: string; look?: 'main' }) {
  const [state, setState] = useState<'copied' | 'failed' | null>(null)
  // Only one thing fits on the clipboard, so the tick does not stay.
  useEffect(() => { if (state !== 'copied') return; const t = setTimeout(() => setState(null), SHOWN_FOR); return () => clearTimeout(t) }, [state])
  const copy = () => navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
  return (
    <div className="space-y-2">
      <Button look={look} className="w-full" onClick={() => void copy()}>{state === 'copied' ? <><Check size={18} aria-hidden />Copied</> : <><Copy size={18} aria-hidden />{label}</>}</Button>
      <span role="status" className="sr-only">{state === 'copied' && 'Copied'}</span>
      {state === 'failed' && <Notice tone="bad">{failed}</Notice>}
    </div>
  )
}

/** The server only knows the token after a sync. */
function SyncNote({ id }: { id: string }) {
  const { sync, syncNow } = useAccount()
  const waiting = useLiveQuery(async () => (await db().pending.get(`widget_tokens:${id}`)) !== undefined, [id])
  if (waiting === undefined) return null
  if (!waiting) return <Notice tone="good">The token is ready to use.</Notice>
  const stuck = sync === 'offline' || sync === 'error'
  return (
    <div className="space-y-2">
      <Notice tone={stuck ? 'warn' : 'soft'}>{stuck ? 'Not sent yet. The token works after this device has synced.' : 'Sending the token to your account.'}</Notice>
      {stuck && <Button className="w-full" onClick={() => void syncNow()}>Sync now</Button>}
    </div>
  )
}
