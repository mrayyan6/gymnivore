import { expect, it, vi } from 'vitest'

vi.stubGlobal('location', { search: '' }); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
const { isStrong } = await import('./account')
const { passkeyProblem } = await import('./passkey')

it('accepts a code or a passkey, never a password alone', () => {
  expect(isStrong('aal2', [{ method: 'password' }, { method: 'totp' }])).toBe(true)
  expect(isStrong('aal1', [{ method: 'passkey' }])).toBe(true)
  expect(isStrong('aal1', [{ method: 'password' }])).toBe(false)
  expect(isStrong(null)).toBe(false)
})
it('says nothing when the prompt was closed and explains the rest', () => {
  expect(passkeyProblem({ name: 'NotAllowedError' })).toBeNull()
  expect(passkeyProblem({ code: 'insufficient_aal' })).toMatch(/6 digit code first/)
  expect(passkeyProblem({ name: 'InvalidStateError' })).toMatch(/already/)
  expect(passkeyProblem({ message: 'odd' })).toMatch(/password/)
})
