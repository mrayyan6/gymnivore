import { supabase } from './supabase'

export interface SavedPasskey { id: string; name: string; added: string }
export const canUsePasskey = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window

/** Turns browser and server errors into one plain sentence. null means the user simply closed the prompt. */
export function passkeyProblem(error: { name?: string; message?: string; code?: string } | null | undefined): string | null {
  const text = `${error?.name ?? ''} ${error?.code ?? ''} ${error?.message ?? ''}`
  if (/NotAllowed|Abort|cancel/i.test(text)) return null
  if (/InvalidState|already|exclude/i.test(text)) return 'This device already has fingerprint sign in.'
  if (/insufficient_aal|AAL2/i.test(text)) return 'Sign in with your password and 6 digit code first, then add your fingerprint.'
  if (/passkey_disabled/i.test(text)) return 'Fingerprint sign in is turned off for this app.'
  if (/not_?found|no .*credential|unknown/i.test(text)) return 'No fingerprint is saved for this app on this device. Use your password instead.'
  if (/fetch|network/i.test(text)) return 'Could not reach the server. Check your internet.'
  return 'Fingerprint sign in did not work. Use your password instead.'
}

export async function listPasskeys(): Promise<SavedPasskey[] | null> {
  const { data, error } = await supabase.auth.passkey.list()
  if (error) return null
  return (data ?? []).map((p) => ({ id: p.id, name: p.friendly_name || 'Fingerprint or face', added: p.created_at }))
}
