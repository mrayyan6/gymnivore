import type { Exercise } from '@/data/exercises'

export interface Planned { sets: number; weight: number | null; reps: number; kind: Exercise['kind'] }
export interface ParsedSet { weight: number | null; reps: number }
export type Choice = 'weight' | 'reps'
export type Parsed =
  | { type: 'sets'; sets: ParsedSet[] }
  | { type: 'skip' }
  /** The number could mean two things. Ask, then call again with the answer. */
  | { type: 'choose'; value: number; options: Choice[] }
  | { type: 'unknown' }

const WORDS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', fifteen: '15', twenty: '20', thirty: '30' }
const N = String.raw`(\d+(?:\.\d+)?)`

/** Reads short messages like "3 sets of 20 instead of 30, same 10 reps". Works without internet or AI. */
export function parseSets(text: string, plan: Planned, choice?: Choice): Parsed {
  let t = ` ${text.toLowerCase().replace(/[×*]/g, 'x').replace(/kgs|kilos?|kilograms?/g, 'kg').replace(/seconds?|secs?/g, 'reps').replace(/\b[a-z]+\b/g, (w) => WORDS[w] ?? w)} `
  if (/\b(skip(ped)?|didn'?t do|did not do)\b/.test(t) && !/\d/.test(t)) return { type: 'skip' }
  if (!/\d/.test(t)) return /\b(done|same|yes|yep|ok|okay|as planned|completed?|finished)\b/.test(t) ? { type: 'sets', sets: fill(plan) } : { type: 'unknown' }

  let { sets, weight, reps } = plan
  let ask: { value: number } | null = null
  let list: number[] | null = null
  let lastReps: number | null = null
  const take = (re: RegExp, use: (m: RegExpMatchArray) => void) => { const m = t.match(re); if (m) { t = t.replace(m[0], ' , '); use(m) } }
  /** A bare number: work out whether it is a weight or a rep count. */
  const place = (value: number, unit?: string) => {
    if (unit === 'kg') weight = value
    else if (unit?.startsWith('rep')) reps = value
    else if (plan.kind === 'time') reps = value
    else if (choice === 'weight') weight = value
    else if (choice === 'reps') reps = value
    else if (value === plan.weight && value !== plan.reps) weight = value
    else if (value === plan.reps && value !== plan.weight) reps = value
    else if (!Number.isInteger(value)) weight = value
    else ask = { value }
  }

  take(new RegExp(`${N}\\s*(kg|reps?|sets?)?\\s*(?:instead of|rather than|not)\\s*(?:\\d+\\s*sets?\\s*of\\s*)?${N}\\s*(kg|reps?|sets?)?`), (m) => {
    const now = Number(m[1]), was = Number(m[3]), unit = m[2] ?? m[4]
    if (unit?.startsWith('set')) { sets = now; return }
    if (unit) return place(now, unit)
    const isWeight = was === plan.weight, isReps = was === plan.reps, isSets = was === plan.sets
    if (isWeight && !isReps && !isSets) weight = now
    else if (isReps && !isWeight && !isSets) reps = now
    else if (isSets && !isWeight && !isReps) sets = now
    else place(now)
  })
  take(new RegExp(`\\blast(?: set| one)?(?: was| only)?\\s*${N}\\s*(?:reps?)?`), (m) => { lastReps = Number(m[1]) })
  take(new RegExp(`\\b(\\d+)\\s*x\\s*(\\d+)(?:\\s*(?:reps?)?\\s*(?:at|@|with|of|x)?\\s*${N}\\s*(?:kg)?)?`), (m) => { sets = Number(m[1]); reps = Number(m[2]); if (m[3]) weight = Number(m[3]) })
  take(/\b(\d+)\s*sets?\b/, (m) => { sets = Number(m[1]) })
  take(/\b\d+(?:\s*(?:,|and|\/|then)\s*\d+)+(?=\s*(?:reps?|,|$|at|@|with))/, (m) => { list = m[0].match(/\d+/g)!.map(Number) })
  take(new RegExp(`(?:at|@|with)\\s*${N}\\s*(?:kg)?(?!\\s*reps?)`), (m) => { weight = Number(m[1]) })
  take(new RegExp(`${N}\\s*kg`), (m) => { weight = Number(m[1]) })
  take(new RegExp(`${N}\\s*(?:reps?)\\b`), (m) => { reps = Number(m[1]) })
  take(new RegExp(`\\b${N}\\b`), (m) => place(Number(m[1])))
  if (/\d/.test(t)) return { type: 'unknown' }
  if (ask) return { type: 'choose', value: (ask as { value: number }).value, options: ['weight', 'reps'] }

  const ok = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max
  const repsList = (list as number[] | null) ?? Array.from({ length: Math.min(sets, 31) }, () => reps)
  if (lastReps != null) repsList[repsList.length - 1] = lastReps
  if (repsList.length < 1 || repsList.length > 10 || !repsList.every((r) => Number.isInteger(r) && ok(r, 600)) || (weight != null && !ok(weight, 500))) return { type: 'unknown' }
  return { type: 'sets', sets: repsList.map((r) => ({ weight, reps: r })) }
}
const fill = (p: Planned): ParsedSet[] => Array.from({ length: p.sets }, () => ({ weight: p.weight, reps: p.reps }))
