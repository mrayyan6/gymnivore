import { z } from 'zod'
import { OUTPUT, type AiInput, type AiOutput, type Task } from '../../src/ai/contract.js'
import { hasExercise } from '../../src/data/exercises.js'
import { PROMPTS } from './prompts.js'

type Json = Record<string, unknown>
type Provider = 'gemini' | 'groq'
const env = (name: string) => process.env[name]?.trim() ?? ''
/** Change a model here when its provider retires it. */
const MODELS = { gemini: 'gemini-3.5-flash-lite', groqPhoto: 'qwen/qwen3.8-27b', groqFast: 'openai/gpt-oss-20b', groqSmart: 'openai/gpt-oss-120b' }
/** Goals and plans can include body details, so they never go to Gemini's free tier. */
export const ORDER: Record<Task, Provider[]> = { food: ['gemini', 'groq'], machine: ['gemini', 'groq'], parse: ['groq'], goal: ['groq'], plan: ['groq'], coach: ['groq'], activity: ['gemini', 'groq'], exercise: ['groq'], meals: ['groq'] }

const LIMITS = new Set(['$schema', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern'])
/** The models only accept a simple schema. The full limits are checked again on the answer. */
export function modelSchema(task: Task): Json {
  const clean = (v: unknown): unknown => Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !LIMITS.has(k)).map(([k, x]) => [k, clean(x)])) : v
  return clean(z.toJSONSchema(OUTPUT[task])) as Json
}

/** The free Groq limit counts every word of a request, also the schema. For the coach the 48 exercise names go in once, and a change with a wrong name is dropped. */
export function coachSchema(): Json {
  const short = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(short)
    if (!v || typeof v !== 'object') return v
    const o = v as Json
    return Array.isArray(o.enum) && o.enum.length > 20 ? { type: 'string' } : Object.fromEntries(Object.entries(o).map(([k, x]) => [k, short(x)]))
  }
  return short(modelSchema('coach')) as Json
}
/** The plan as one short line for each day, instead of one object for each exercise */
export function coachText({ plan, allowed, history, text, ...rest }: AiInput<'coach'>): string {
  const days = [1, 2, 3, 4, 5, 6, 7].flatMap((d) => { const items = plan.filter((p) => p.weekday === d); return items.length ? [`weekday ${d}: ${items.map((p) => `${p.exercise_id} ${p.sets} x ${p.rep_min} to ${p.rep_max}`).join(', ')}`] : [] })
  return JSON.stringify({ facts: rest.facts, plan: days, training_days: rest.training_days, priority: rest.priority, allowed: allowed.join(' '), history, text })
}
function knownOnly(raw: unknown): unknown {
  const v = raw as { prefer?: unknown[]; avoid?: unknown[]; changes?: { exercise_id?: string; new_exercise_id?: string | null }[] }
  const known = (id: unknown) => typeof id === 'string' && hasExercise(id)
  if (!v || !Array.isArray(v.prefer) || !Array.isArray(v.avoid) || !Array.isArray(v.changes)) return raw
  return { ...v, prefer: v.prefer.filter(known), avoid: v.avoid.filter(known), changes: v.changes.filter((c) => known(c.exercise_id) && (c.new_exercise_id == null || known(c.new_exercise_id))) }
}

/** Long answers are cut to size instead of thrown away. Anything else that does not fit is still refused. */
export function trim(value: unknown, schema: Json): unknown {
  if (typeof value === 'string') return typeof schema.maxLength === 'number' ? value.slice(0, schema.maxLength) : value
  if (Array.isArray(value)) return value.slice(0, (schema.maxItems as number | undefined) ?? value.length).map((v) => trim(v, (schema.items ?? {}) as Json))
  if (value && typeof value === 'object') { const props = (schema.properties ?? {}) as Record<string, Json>; return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, props[k] ? trim(v, props[k]) : v])) }
  return value
}

async function post(url: string, headers: Record<string, string>, body: Json, ms: number): Promise<Json> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) })
  if (!res.ok) throw new Error(`status ${res.status}`)
  return (await res.json()) as Json
}

async function gemini(task: Task, input: Json, photo: string | null, key: string) {
  const { photo: _, ...rest } = input
  const reply = await post('https://generativelanguage.googleapis.com/v1beta/interactions', { 'x-goog-api-key': key, 'api-revision': '2026-05-20' }, {
    model: MODELS.gemini, store: false, system_instruction: PROMPTS[task],
    input: [{ type: 'text', text: JSON.stringify(rest) }, ...(photo ? [{ type: 'image', data: photo, mime_type: 'image/jpeg' }] : [])],
    response_format: { type: 'text', mime_type: 'application/json', schema: modelSchema(task) },
  }, 25_000)
  const steps = (reply.steps ?? []) as { type?: string; content?: { type?: string; text?: string }[] }[]
  return steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('')
}

async function groq(task: Task, input: Json, photo: string | null, key: string, spare = false) {
  const { photo: _, ...rest } = input
  const model = photo ? MODELS.groqPhoto : !spare && (task === 'goal' || task === 'plan' || task === 'coach' || task === 'exercise' || task === 'meals') ? MODELS.groqSmart : MODELS.groqFast
  const coach = task === 'coach', schema = coach ? coachSchema() : modelSchema(task)
  const reply = await post('https://api.groq.com/openai/v1/chat/completions', { authorization: `Bearer ${key}` }, {
    model, max_completion_tokens: photo ? 900 : coach ? 1400 : task === 'exercise' ? 1800 : 2500, // the photo model allows about 1000 a minute
    ...(coach || task === 'exercise' ? { reasoning_effort: 'low' } : {}),
    messages: [
      { role: 'system', content: photo ? `${PROMPTS[task]} JSON schema: ${JSON.stringify(schema)}` : PROMPTS[task] },
      { role: 'user', content: photo ? [{ type: 'text', text: JSON.stringify(rest) }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${photo}` } }] : coach ? coachText(rest as AiInput<'coach'>) : JSON.stringify(rest) },
    ],
    response_format: photo ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: task, strict: true, schema } },
  }, 25_000)
  return ((reply.choices as { message?: { content?: string } }[] | undefined)?.[0]?.message?.content) ?? ''
}

/** Checks that make sense for food, whatever the model says. */
function sane<T extends Task>(task: T, data: AiOutput<T>): AiOutput<T> {
  if (task !== 'food') return data
  const food = data as AiOutput<'food'>
  return { ...food, items: food.items.map((i) => {
    const [low, mid, high] = [i.kcal_low, i.kcal, i.kcal_high].sort((a, b) => a - b)
    const cap = i.grams ? Math.min(high, i.grams * 9) : high
    const kcal = Math.min(mid, cap)
    return { ...i, kcal_low: Math.min(low, kcal), kcal, kcal_high: cap, protein_g: Math.min(i.protein_g, Math.round(kcal / 4)), carbs_g: Math.min(i.carbs_g, Math.round(kcal / 4)), fat_g: Math.min(i.fat_g, Math.round(kcal / 9)) }
  }) } as AiOutput<T>
}

export async function ask<T extends Task>(task: T, input: AiInput<T>): Promise<{ data: AiOutput<T>; provider: Provider } | null> {
  const photo = ((input as Json).photo as string | null | undefined) ?? null
  // Each Groq model has its own limit, so the smaller one can still answer when the coach was asked a lot.
  const tries = [...ORDER[task].map((provider) => ({ provider, spare: false })), ...(task === 'coach' || task === 'exercise' ? [{ provider: 'groq' as const, spare: true }] : [])]
  for (const { provider, spare } of tries) {
    const key = env(provider === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY')
    if (!key) continue
    try {
      const raw = JSON.parse(await (provider === 'gemini' ? gemini(task, input as Json, photo, key) : groq(task, input as Json, photo, key, spare)))
      return { data: sane(task, OUTPUT[task].parse(trim(task === 'coach' ? knownOnly(raw) : raw, z.toJSONSchema(OUTPUT[task]) as Json)) as AiOutput<T>), provider }
    } catch (e) {
      // Only the kind of failure is logged, never the user's text, photo or a key.
      console.warn(`ai ${task} ${provider}: ${e instanceof z.ZodError ? 'answer did not fit' : e instanceof SyntaxError ? 'not json' : e instanceof Error ? e.message.slice(0, 60) : 'failed'}`)
    }
  }
  return null
}
