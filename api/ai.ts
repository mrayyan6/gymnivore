import { INPUT, type Task } from '../src/ai/contract.js'
import { ask } from './_lib/ai.js'
import { bearer, callDb, json } from './_lib/http.js'

const KIND: Record<Task, string> = { food: 'food', machine: 'machine', parse: 'parse', goal: 'coach', plan: 'coach', coach: 'coach', activity: 'food', exercise: 'coach', meals: 'coach' }
const MAX_BODY = 1_500_000

/** A real JPEG with no camera details, so location never leaves the phone. */
export function photoProblem(base64: string): string | null {
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return 'That file is not a photo the app can read.'
  return bytes.subarray(0, 65_536).includes('Exif') ? 'The photo still has camera details in it. Try again.' : null
}

export async function POST(req: Request): Promise<Response> {
  const fail = (error: string, status: number) => json({ ok: false, error }, status)
  const login = bearer(req)
  if (!login) return fail('Sign in first.', 401)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return fail('That photo is too large.', 413)
  const raw = await req.text()
  if (raw.length > MAX_BODY) return fail('That photo is too large.', 413)
  let body: { task?: unknown; input?: unknown }
  try { body = JSON.parse(raw) } catch { return fail('Bad request.', 400) }
  if (typeof body?.task !== 'string' || !Object.hasOwn(INPUT, body.task)) return fail('Bad request.', 400)
  const task = body.task as Task
  const input = INPUT[task].safeParse(body.input)
  if (!input.success) return fail('Something in that request was not valid.', 400)
  const photo = (input.data as { photo?: string | null }).photo
  const problem = photo ? photoProblem(photo) : null
  if (problem) return fail(problem, 400)

  // One database call checks the login, the 6 digit code and the daily limit before any AI is used.
  let claim: Awaited<ReturnType<typeof callDb>>
  try { claim = await callDb('claim_ai_call', { p_kind: KIND[task] }, login) } catch { return fail('Could not reach the database.', 503) }
  if (claim.status === 401 || claim.status === 403) return fail('Sign in again.', 401)
  if (claim.data === false) return fail('The daily AI limit is used up. It resets at midnight.', 429)
  if (claim.data !== true) return fail('Could not check your account.', 503)

  const answer = await ask(task, input.data as never)
  return answer ? json({ ok: true, ...answer }) : fail('The AI is not available right now. You can still enter it by hand.', 502)
}
