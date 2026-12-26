export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
export const bearer = (req: Request) => /^Bearer ([\w.~+/=-]{20,4096})$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? null

/** Calls one database function. Without a login it runs as a stranger, which can only use the widget lookup. */
export async function callDb(name: string, args: unknown, login?: string) {
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Database address is missing')
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(login ? { authorization: `Bearer ${login}` } : {}) }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) })
  return { status: res.status, data: (await res.json().catch(() => null)) as unknown }
}
