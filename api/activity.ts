import { z } from 'zod'
import { bearer, callDb, json } from './_lib/http.js'

const amount = z.number().min(0).max(10_000).nullable()
const ROWS = z.array(z.object({ key: z.string().min(1).max(80), local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kind: z.enum(['football', 'run', 'walk', 'cycle', 'swim', 'other', 'steps']), minutes: amount, km: z.number().min(0).max(300).nullable(), steps: z.number().int().min(0).max(200_000).nullable(), kcal: amount })).max(40)

/** Steps and workouts from Samsung Health, sent by the Android app with its widget token. */
export async function POST(req: Request): Promise<Response> {
  const token = bearer(req)
  if (!token) return json({ error: 'No access' }, 401)
  const text = await req.text()
  if (text.length > 20_000) return json({ error: 'Too large' }, 413)
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return json({ error: 'Bad request' }, 400) }
  const rows = ROWS.safeParse(raw)
  if (!rows.success) return json({ error: 'Bad request' }, 400)
  try {
    const { status, data } = await callDb('save_activities', { p_token: token, p_rows: rows.data })
    if (status !== 200) return json({ error: 'Not available' }, 503)
    return data === true ? json({ ok: true }) : json({ error: 'No access' }, 401)
  } catch { return json({ error: 'Not available' }, 503) }
}
