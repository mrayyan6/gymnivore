import type { AiInput } from '@/ai/contract'
import { EXERCISES, isBuiltIn, MUSCLES } from '@/data/exercises'
import { WEEKDAYS } from '@/data/basePlan'
import type { Focus, SetRow, UserSettings, Workout } from '@/data/types'
import { daysBetween, weekdayOf } from '@/lib/dates'
import { trained, type ChangeInput } from '@/rules/changes'
import { gymHas } from '@/rules/goal'
import { activeFocus, setsPerMuscle } from '@/rules/plan'
import { isDone, startedOn, startsLater } from '@/screens/day/model'
import { buildLifts, headline, weekPerMuscle } from '@/screens/progress/data'

type Settings = Pick<UserSettings, 'training_days' | 'priority_muscles' | 'goal_mode'>
type Data = Omit<ChangeInput, 'settings'> & { settings: Settings; sets: SetRow[] }

const GOALS: Record<UserSettings['goal_mode'], string> = { gain: 'gain muscle', maintain: 'keep the same weight', lose: 'lose fat' }
/** Latest trained first, so the oldest lifts are the ones left out. */
const MOST_LIFTS = 12

/** What the code knows, in a few lines. No name and no body weight. */
export function planFacts({ planItems, settings, sets }: Pick<Data, 'planItems' | 'settings' | 'sets'>): string {
  const weekly = setsPerMuscle(trained(planItems, settings.training_days).filter((p) => isBuiltIn(p.exercise_id)), true)
  const lifts = buildLifts(sets, []).all
  const lines = (['improving', 'flat', 'dropping'] as const).flatMap((kind) => {
    const ids = lifts.filter((l) => l.verdict.kind === kind).slice(0, MOST_LIFTS).map((l) => l.exercise.id)
    return ids.length ? [`Lifts ${kind}: ${ids.join(', ')}.`] : []
  })
  return [`Goal: ${GOALS[settings.goal_mode]}.`, `Direct sets a week now: ${MUSCLES.map((m) => `${m.id} ${weekly[m.id]}`).join(', ')}.`, ...lines].join('\n').slice(0, 1500)
}

/** Only what the AI needs to answer. */
export function planInput(text: string, data: Data): AiInput<'plan'> {
  const { planItems, equipment, settings } = data
  return {
    text: text.trim(),
    plan: planItems.filter((p) => !p.deleted && isBuiltIn(p.exercise_id)).sort((a, b) => a.weekday - b.weekday || a.position - b.position).slice(0, 80)
      .map(({ weekday, exercise_id, sets, rep_min, rep_max }) => ({ weekday, exercise_id, sets, rep_min, rep_max })),
    allowed: EXERCISES.filter(gymHas(equipment)).map((e) => e.id),
    training_days: settings.training_days, priority: settings.priority_muscles, facts: planFacts(data),
  }
}

export interface CoachData extends Omit<Data, 'settings'> { settings: UserSettings; focuses: Focus[]; workouts: Workout[]; date: string }
export interface Said { who: 'me' | 'coach'; text: string }

/** Everything the coach may know about training. The code works it out, so the AI does not have to guess. No name and no body weight. */
export function coachFacts({ date, settings, planItems, focuses, workouts, sets }: CoachData): string {
  const start = startedOn(workouts, sets, settings.comeback_start), waits = startsLater({ workouts, sets, settings }, date)
  const done = sets.filter((s) => isDone(s)), days = new Set(done.map((s) => s.local_date))
  const lifts = buildLifts(sets, settings.priority_muscles).all
  const goal = activeFocus(focuses, date)
  const lines = [
    `Today is ${WEEKDAYS[weekdayOf(date)]} ${date}.`,
    waits ? `Training starts on ${WEEKDAYS[weekdayOf(waits)]} ${waits}. Nothing is planned before that.` : start && `Training in the app since ${start}.`,
    settings.comeback_start && daysBetween(settings.comeback_start, date) < 14 && `The first two weeks from ${settings.comeback_start} are easier on purpose, and a monthly goal only adds work after them.`,
    goal ? `Goal this month: ${goal.muscles.join(' and ')}.` : 'No monthly goal is set.',
    done.length ? `Logged so far: ${days.size} training days, ${done.length} sets.` : 'No sets are logged yet, so there is no progress to judge.',
    done.length > 0 && `Direct sets this week, done of planned: ${weekPerMuscle({ date, planItems, focuses, settings, sets, start: waits, priority: settings.priority_muscles }).map((m) => `${m.muscle} ${m.done} of ${m.planned}`).join(', ')}.`,
    ...lifts.slice(0, 20).map((l) => `${l.exercise.id}: ${headline(l).value} ${headline(l).unit} on ${l.lastDate}, ${l.verdict.kind === 'early' ? `too early to judge (${l.verdict.sessions} of ${l.verdict.needed} sessions)` : `${l.verdict.kind}, ${l.verdict.percent} percent in 4 weeks`}.`),
  ]
  return [planFacts({ planItems, settings, sets }), ...lines.filter(Boolean)].join('\n').slice(0, 3500)
}

export const coachInput = (text: string, history: Said[], data: CoachData): AiInput<'coach'> =>
  ({ ...planInput(text, data), history: history.slice(-6).map((h) => ({ who: h.who, text: h.text.slice(0, 1200) })), facts: coachFacts(data) })
