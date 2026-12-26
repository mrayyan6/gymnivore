import { NOT_A_MEAL } from '@/data/foods'
import type { Serving } from './logic'

export interface Idea { foods: Serving[]; kcal: number; protein: number }

/** Below this there is no real meal left to suggest. */
export const LITTLE_KCAL = 100
const MAX_FOODS = 3
const POOL = 80
/** Portions are not weighed this exactly, so gaps within 5 g count as equal. */
const PROTEIN_STEP = 5

const density = (s: Serving) => s.protein / s.kcal
const mine = (foods: Serving[]) => foods.filter((s) => s.kind === 'mine').length
const fitsTogether = (foods: Serving[], next: Serving) => next.kind === 'mine' || foods.every((s) => s.kind !== next.kind)

/** Groups of up to 3 foods within the calories left, nearest to the protein left. With no protein left to reach, they fill the calories instead. */
export function mealIdeas(servings: Serving[], kcalLeft: number, proteinLeft: number | null, limit = 4): Idea[] {
  if (kcalLeft < LITTLE_KCAL) return []
  const pool = servings.filter((s) => !(s.kind !== 'mine' && NOT_A_MEAL.has(s.kind)) && s.kcal > 0 && s.kcal <= kcalLeft)
    .sort((a, b) => mine([b]) - mine([a]) || density(b) - density(a) || a.key.localeCompare(b.key)).slice(0, POOL)

  const all: Idea[] = []
  const grow = (from: number, idea: Idea) => {
    for (let i = from; i < pool.length; i++) {
      const s = pool[i]
      if (idea.kcal + s.kcal > kcalLeft || !fitsTogether(idea.foods, s)) continue
      const next = { foods: [...idea.foods, s], kcal: idea.kcal + s.kcal, protein: idea.protein + s.protein }
      all.push(next)
      if (next.foods.length < MAX_FOODS) grow(i + 1, next)
    }
  }
  grow(0, { foods: [], kcal: 0, protein: 0 })

  const wantsProtein = proteinLeft !== null && proteinLeft > PROTEIN_STEP
  const ranked = all.map((idea) => {
    const kcalGap = kcalLeft - idea.kcal
    const gap = wantsProtein ? Math.abs(proteinLeft - idea.protein) : kcalGap
    return { idea, gap, kcalGap, near: Math.round(gap / (wantsProtein ? PROTEIN_STEP : 50)), mine: mine(idea.foods), key: idea.foods.map((s) => s.key).join() }
  }).sort((a, b) => a.near - b.near || b.mine - a.mine || a.idea.foods.length - b.idea.foods.length || a.gap - b.gap || a.kcalGap - b.kcalGap || a.key.localeCompare(b.key))

  const picked: Idea[] = []
  const uses = new Map<string, number>()
  for (const { idea } of ranked) {
    if (picked.length === limit) break
    const tooSimilar = idea.foods.some((s) => (uses.get(s.key) ?? 0) >= 2) || picked.some((p) => { const shared = p.foods.filter((s) => idea.foods.includes(s)).length; return shared >= 2 || shared === Math.min(p.foods.length, idea.foods.length) })
    if (tooSimilar) continue
    picked.push(idea)
    for (const s of idea.foods) uses.set(s.key, (uses.get(s.key) ?? 0) + 1)
  }
  return picked
}
