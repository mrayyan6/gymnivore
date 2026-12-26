import { bearer, callDb, json } from './_lib/http.js'

/** Read only. The token finds one person's small daily summary and nothing else. */
export async function GET(req: Request): Promise<Response> {
  const token = bearer(req)
  if (!token) return json({ error: 'No access' }, 401)
  try {
    const { status, data } = await callDb('widget_summary', { p_token: token })
    if (status !== 200) return json({ error: 'Not available' }, 503)
    return data ? json(data) : json({ error: 'No access' }, 401)
  } catch { return json({ error: 'Not available' }, 503) }
}
