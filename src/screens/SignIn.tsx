import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Fingerprint } from 'lucide-react'
import { useAccount } from '@/lib/account'
import { canUsePasskey, passkeyProblem } from '@/lib/passkey'
import { configured, supabase } from '@/lib/supabase'
import { Button, Field, Notice } from '@/ui/kit'

const Frame = ({ title, sub, children }: { title: string; sub: string; children: ReactNode }) => (
  <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-5 px-5 py-10">
    <img src="/icon.svg" alt="" width={56} height={56} className="rounded-xl" />
    <div><h1 className="text-2xl font-bold">{title}</h1><p className="mt-1 text-soft">{sub}</p></div>
    {children}
  </main>
)
const friendly = (m: string) => /invalid login/i.test(m) ? 'That email and password do not match.' : /rate|too many/i.test(m) ? 'Too many tries. Wait a minute, then try again.' : /fetch|network/i.test(m) ? 'Could not reach the server. Check your internet.' : /totp|code|challenge/i.test(m) ? 'That code did not work. Use the newest one in your authenticator app.' : m

export function SignIn() {
  const { refresh } = useAccount()
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setError('')
    const f = new FormData(e.currentTarget)
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) })
    if (error) setError(friendly(error.message)); else await refresh()
    setBusy(false)
  }
  const withFingerprint = async () => {
    setBusy(true); setError('')
    const { error } = await supabase.auth.signInWithPasskey().catch((e: unknown) => ({ error: e as Error }))
    if (error) setError(passkeyProblem(error) ?? ''); else await refresh()
    setBusy(false)
  }
  return (
    <Frame title="Sign in to Gymnivore" sub="Accounts are made in the Supabase project of this app.">
      {!configured && <Notice tone="warn">The database is not connected yet. Add its address and public key to the settings file.</Notice>}
      {configured && canUsePasskey() && (
        <>
          <Button look="main" disabled={busy} onClick={() => void withFingerprint()}><Fingerprint size={20} />Use fingerprint</Button>
          <p className="text-center text-sm text-soft">Or use your password. The first time on a new device, you also need a code.</p>
        </>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" look={canUsePasskey() ? 'plain' : 'main'} disabled={busy || !configured}>{busy ? 'Signing in' : 'Sign in with password'}</Button>
      </form>
    </Frame>
  )
}

function CodeForm({ factorId, onDone }: { factorId: string; onDone: () => Promise<void> }) {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setError('')
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\D/g, '')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) setError(friendly(error.message)); else await onDone()
    setBusy(false)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="6 digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required className="font-num text-2xl tracking-widest" />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" look="main" disabled={busy}>{busy ? 'Checking' : 'Continue'}</Button>
    </form>
  )
}

export function EnterCode() {
  const { refresh, signOut } = useAccount()
  const [factor, setFactor] = useState('')
  useEffect(() => { void supabase.auth.mfa.listFactors().then(({ data }) => setFactor(data?.totp[0]?.id ?? '')) }, [])
  return (
    <Frame title="Enter your code" sub="Open your authenticator app and type the 6 digits shown for Gymnivore.">
      {factor && <CodeForm factorId={factor} onDone={refresh} />}
      <Button look="quiet" onClick={() => void signOut()}>Use another account</Button>
    </Frame>
  )
}

export function SetUpCode() {
  const { refresh, signOut } = useAccount()
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [error, setError] = useState('')
  const start = async () => {
    setError('')
    const { data: old } = await supabase.auth.mfa.listFactors()
    for (const f of old?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Gymnivore', friendlyName: `Gymnivore ${Date.now()}` })
    if (error) setError(friendly(error.message)); else setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }
  return (
    <Frame title="Protect your account" sub="Scan a QR code once with an authenticator app, such as Google Authenticator. It then shows a new 6 digit code every 30 seconds.">
      {error && <Notice tone="bad">{error}</Notice>}
      {!setup ? <Button look="main" onClick={() => void start()}>Show the QR code</Button> : (
        <>
          <img src={setup.qr} alt="QR code for your authenticator app" width={208} height={208} className="self-center rounded-2xl bg-white p-2" />
          <details><summary className="min-h-11 cursor-pointer py-2 text-accent">I cannot scan it</summary><p className="text-sm text-soft">Type this key into the authenticator app:</p><code className="break-all">{setup.secret}</code></details>
          <CodeForm factorId={setup.id} onDone={refresh} />
        </>
      )}
      <Button look="quiet" onClick={() => void signOut()}>Use another account</Button>
    </Frame>
  )
}
