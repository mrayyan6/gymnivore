import { save } from '@/lib/db'

/** 32 random bytes as base64url, which is always 43 characters. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** SHA-256 of the token text, the same way the database checks it. */
export async function hashToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const LABEL_MAX = 40
export const cleanLabel = (text: string) => text.trim().slice(0, LABEL_MAX).trim() || 'Phone'

/** Saves only the hash. The token itself is returned once and kept nowhere. */
export async function createToken(label: string): Promise<{ id: string; token: string }> {
  const token = newToken()
  const [row] = await save('widget_tokens', { label: cleanLabel(label), token_hash: await hashToken(token) })
  return { id: row.id, token }
}
