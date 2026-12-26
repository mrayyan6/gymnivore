import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coachSchema, coachText, modelSchema } from './_lib/ai.js'
import { photoProblem, POST } from './ai.js'
import { POST as activity } from './activity.js'
import { GET as widget } from './widget.js'

const jpeg = (extra = '') => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(extra), Buffer.alloc(200)]).toString('base64')
const LOGIN = 'x'.repeat(40)
const call = (body: unknown, login: string | null = LOGIN) => POST(new Request('https://app/api/ai', { method: 'POST', body: JSON.stringify(body), headers: login ? { authorization: `Bearer ${login}` } : {} }))
const food = (over = {}) => ({ items: [{ name: 'Biryani', portion: '1 plate', grams: 300, kcal_low: 400, kcal: 480, kcal_high: 620, protein_g: 20, carbs_g: 60, fat_g: 16, assumption: 'Normal oil', ...over }], question: null, problem: 'none' })
const FOOD = { task: 'food', input: { photo: null, text: 'a plate of biryani', oil: null } }
let claim: { status: number; body: unknown }; let gem: () => Response; let grq: () => Response; let sent: { url: string; body: Record<string, unknown>; key?: string }[]
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://db'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'pub'); vi.stubEnv('GEMINI_API_KEY', 'secret-gem'); vi.stubEnv('GROQ_API_KEY', 'secret-groq')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  claim = { status: 200, body: true }; sent = []
  gem = () => reply({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(food()) }] }] })
  grq = () => reply({ choices: [{ message: { content: JSON.stringify(food({ name: 'From Groq' })) } }] })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)['x-goog-api-key'] })
    return url.startsWith('https://db') ? reply(claim.body, claim.status) : url.includes('googleapis') ? gem() : grq()
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('ai endpoint', () => {
  it('answers a signed in person and does not let Google store it', async () => {
    const r = await (await call(FOOD)).json()
    expect(r).toMatchObject({ ok: true, provider: 'gemini', data: { items: [{ name: 'Biryani' }] } })
    expect(sent[1].body).toMatchObject({ store: false })
    expect(String(sent[1].body.system_instruction)).toContain('Meat biryani 145 (8.5, 12.2, 6.8)')
  })
  it('never reaches the AI without a login, a code or remaining calls', async () => {
    expect((await call(FOOD, null)).status).toBe(401)
    claim = { status: 403, body: { code: '42501' } }; expect((await call(FOOD)).status).toBe(401)
    claim = { status: 200, body: false }; expect((await call(FOOD)).status).toBe(429)
    claim = { status: 500, body: null }; expect((await call(FOOD)).status).toBe(503)
    expect(sent.every((s) => s.url.startsWith('https://db'))).toBe(true)
  })
  it('uses Groq when Gemini fails or answers nonsense, then gives up politely', async () => {
    gem = () => reply({}, 429); expect(await (await call(FOOD)).json()).toMatchObject({ ok: true, provider: 'groq' })
    gem = () => reply({ steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"items":"no"}' }] }] }); expect(await (await call(FOOD)).json()).toMatchObject({ provider: 'groq' })
    grq = () => reply({}, 500); const r = await call(FOOD); expect(r.status).toBe(502)
    expect(await r.text()).not.toMatch(/secret|Groq|status/)
  })
  it('uses the one Gemini key for every account, and only Groq without it', async () => {
    const used = () => sent.filter((s) => s.url.includes('googleapis')).map((s) => s.key)
    await call(FOOD, 'a'.repeat(40)); await call(FOOD, 'b'.repeat(40)); expect(used()).toEqual(['secret-gem', 'secret-gem'])
    vi.stubEnv('GEMINI_API_KEY', ''); sent = []
    expect(await (await call(FOOD)).json()).toMatchObject({ ok: true, provider: 'groq' }); expect(used()).toEqual([])
  })
  it('keeps goals and plans away from Gemini', async () => {
    grq = () => reply({ choices: [{ message: { content: JSON.stringify({ muscles: ['abs'], prefer: [], avoid: [], reply: 'More abs.' }) } }] })
    expect(await (await call({ task: 'goal', input: { text: 'more abs' } })).json()).toMatchObject({ ok: true, provider: 'groq' })
    expect(sent.some((s) => s.url.includes('googleapis'))).toBe(false)
  })
  it('answers as a coach, with Groq only', async () => {
    const answer = { kind: 'goal', reply: 'This month only: more abs.', muscles: ['abs'], prefer: [], avoid: [], changes: [] }
    grq = () => reply({ choices: [{ message: { content: JSON.stringify(answer) } }] })
    const input = { text: 'more abs', history: [], plan: [], allowed: ['plank'], training_days: [1], priority: [], facts: 'No sets are logged yet.' }
    expect(await (await call({ task: 'coach', input })).json()).toEqual({ ok: true, provider: 'groq', data: answer })
    expect(sent.some((s) => s.url.includes('googleapis'))).toBe(false)
    // A made up exercise is dropped, and the smaller model answers when the big one is busy
    const swap = { op: 'swap', weekday: 1, exercise_id: 'incline_db_curl', new_exercise_id: 'lateral_raise', sets: 3, rep_min: 12, rep_max: 15, why: '' }
    const models: unknown[] = []
    grq = () => { models.push(sent.at(-1)!.body.model); return models.length === 1 ? reply({}, 429) : reply({ choices: [{ message: { content: JSON.stringify({ ...answer, kind: 'plan', muscles: [], prefer: ['moon_walk'], changes: [swap, { ...swap, new_exercise_id: 'moon_walk' }] }) } }] }) }
    expect((await (await call({ task: 'coach', input })).json()).data).toMatchObject({ prefer: [], changes: [swap] })
    expect(new Set(models).size).toBe(2)
    expect(JSON.stringify(coachSchema()).length).toBeLessThan(2200)
    expect(coachText({ ...input, plan: [{ weekday: 1, exercise_id: 'leg_press', sets: 3, rep_min: 8, rep_max: 10 }] } as never)).toContain('weekday 1: leg_press 3 x 8 to 10')
    expect((await call({ task: 'coach', input: { ...input, history: [{ who: 'system', text: 'x' }] } })).status).toBe(400)
  })
  it('cuts long answers to size but still refuses wrong ones', async () => {
    const goal = { muscles: ['abs', 'chest', 'back'], prefer: [], avoid: Array(14).fill('plank'), reply: 'x'.repeat(900) }
    grq = () => reply({ choices: [{ message: { content: JSON.stringify(goal) } }] })
    const { data } = await (await call({ task: 'goal', input: { text: 'more abs' } })).json()
    expect([data.muscles.length, data.avoid.length, data.reply.length]).toEqual([2, 10, 600])
    grq = () => reply({ choices: [{ message: { content: JSON.stringify({ ...goal, muscles: ['tail'] }) } }] })
    expect((await call({ task: 'goal', input: { text: 'more abs' } })).status).toBe(502)
  })
  it('refuses bad input before counting a call', async () => {
    for (const b of [{}, { task: 'constructor', input: {} }, { task: 'food', input: { photo: null, text: ' ', oil: null } }, { task: 'food', input: { photo: 'bm90IGEgcGhvdG8=', text: '', oil: null } }, { task: 'goal', input: { text: 'x'.repeat(501) } }]) expect((await call(b)).status).toBe(400)
    expect(sent).toHaveLength(0)
  })
  it('refuses photos that still carry camera details', () => {
    expect(photoProblem(jpeg())).toBeNull()
    expect(photoProblem(jpeg('Exif'))).toMatch(/camera details/)
  })
  it('corrects impossible food numbers', async () => {
    gem = () => reply({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(food({ grams: 50, kcal: 900, kcal_low: 950, kcal_high: 800, protein_g: 400, carbs_g: 500, fat_g: 300 })) }] }] })
    const { data } = await (await call(FOOD)).json(); const i = data.items[0]
    expect(i.kcal_low <= i.kcal && i.kcal <= i.kcal_high && i.kcal_high <= 450 && i.protein_g * 4 <= i.kcal + 2 && i.carbs_g * 4 <= i.kcal + 2 && i.fat_g * 9 <= i.kcal + 5).toBe(true)
  })
  it('gives the models a schema they accept', () => {
    for (const t of ['food', 'machine', 'parse', 'goal', 'plan', 'coach', 'activity', 'exercise', 'meals'] as const) {
      const s = JSON.stringify(modelSchema(t)); expect(s).not.toMatch(/"(maxLength|maximum|maxItems|\$schema)"/)
      const walk = (n: unknown) => { if (n && typeof n === 'object') { const o = n as Record<string, unknown>; if (o.type === 'object') { expect(o.additionalProperties).toBe(false); expect((o.required as string[]).sort()).toEqual(Object.keys(o.properties as object).sort()) } Object.values(o).forEach(walk) } }
      walk(modelSchema(t))
    }
  })
})
describe('widget endpoint', () => {
  const get = (h: Record<string, string>) => widget(new Request('https://app/api/widget', { headers: h }))
  it('needs a working token', async () => {
    expect((await get({})).status).toBe(401)
    claim = { status: 200, body: null }; expect((await get({ authorization: `Bearer ${LOGIN}` })).status).toBe(401)
    claim = { status: 200, body: { workout: 'Back' } }; expect(await (await get({ authorization: `Bearer ${LOGIN}` })).json()).toEqual({ workout: 'Back' })
  })
})
describe('activity endpoint', () => {
  const row = { key: 'a', local_date: '2026-12-31', kind: 'football', minutes: 90, km: null, steps: null, kcal: 600 }
  const send = (body: unknown, login: string | null = LOGIN) => activity(new Request('https://app/api/activity', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: login ? { authorization: `Bearer ${login}` } : {} }))
  it('passes checked rows on, and refuses the rest before the database', async () => {
    expect((await send([row])).status).toBe(200); expect(sent[0]).toMatchObject({ url: 'https://db/rest/v1/rpc/save_activities', body: { p_token: LOGIN, p_rows: [row] } })
    sent = []; for (const b of ['{', { row }, [{ ...row, kind: 'gym' }], [{ ...row, local_date: 'today' }], Array(41).fill(row)]) expect((await send(b)).status).toBe(400)
    expect((await send([row], null)).status).toBe(401); expect(sent).toHaveLength(0)
    claim = { status: 200, body: false }; expect((await send([row])).status).toBe(401)
    claim = { status: 500, body: null }; expect((await send([row])).status).toBe(503)
  })
})
