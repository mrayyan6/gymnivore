import { callDb, json } from './_lib/http.js'

/** A few tiny lookups a day, so the free database is less likely to pause during a break from the gym. */
export async function GET(): Promise<Response> {
  try { return json({ ok: (await callDb('widget_summary', { p_token: 'keepalive' })).status === 200 }) } catch { return json({ ok: false }, 503) }
}
