import 'fake-indexeddb/auto'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { db, useAccount } from '@/lib/db'
import { cleanLabel, createToken, hashToken, newToken } from './token'

describe('widget token', () => {
  it('is 43 characters of base64url and never the same twice', () => {
    const many = Array.from({ length: 200 }, newToken)
    expect(many.every((t) => /^[\w-]{43}$/.test(t))).toBe(true)
    expect(new Set(many).size).toBe(200)
  })
  it('hashes the text like the database does', async () => {
    expect(await hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    const token = newToken()
    expect(await hashToken(token)).toBe(createHash('sha256').update(token, 'utf8').digest('hex'))
  })
  it('keeps the name inside the database limit', () => {
    expect(cleanLabel('  ')).toBe('Phone')
    expect(cleanLabel(` ${'a'.repeat(60)} `)).toHaveLength(40)
  })
  it('stores only the hash', async () => {
    useAccount('tokens')
    const { id, token } = await createToken(' My phone ')
    const rows = await db().widget_tokens.toArray()
    expect(rows).toMatchObject([{ id, label: 'My phone', token_hash: await hashToken(token), deleted: false }])
    expect(JSON.stringify(rows)).not.toContain(token)
    expect(await db().pending.get(`widget_tokens:${id}`)).toBeTruthy()
  })
})
