import { WEEKDAYS } from '@/data/basePlan'
import { allExercises, exercise, hasExercise, isAvailable, muscleLabel, type Exercise } from '@/data/exercises'
import type { Equipment, Focus, FocusChange, Muscle, PlanItem, SetRow, UserSettings } from '@/data/types'
import { addDays, daysBetween } from '@/lib/dates'
import { dayPlan, setsPerMuscle } from './plan'

export const MAX_MINUTES = 75
export const MAX_ADDED = 2
export const GOAL_SETS = 3
/** Weekly sets, with helping sets as half, above which one extra exercise is enough. */
const PLENTY = 30

const WARM_UP = 8 * 60, SET_UP = 90, PER_SET = 40
const LONG_REST = new Set(['bench_press', 'leg_press', 'smith_squat', 'back_squat', 'hack_squat'])
const MEDIUM_REST = new Set([
  'incline_press', 'incline_db_press', 'chest_press_machine', 'shoulder_press', 'db_shoulder_press',
  'lat_pulldown', 'pull_up', 'cable_row', 'pendlay_row', 'chest_supported_row',
])

export function restSeconds(id: string) {
  if (LONG_REST.has(id)) return 150
  if (MEDIUM_REST.has(id)) return 120
  return exercise(id).muscle === 'abs' ? 60 : 90
}
type Work = Pick<PlanItem, 'exercise_id' | 'sets'>
/** Rest is counted between sets. The move to the next exercise is the set up time. */
export const secondsFor = (items: Work[]) =>
  items.length ? items.reduce((sum, i) => sum + SET_UP + i.sets * PER_SET + (i.sets - 1) * restSeconds(i.exercise_id), WARM_UP) : 0
export const minutesFor = (items: Work[]) => Math.round(secondsFor(items) / 60)

type Owned = Pick<Equipment, 'type' | 'exercise_ids' | 'confirmed' | 'deleted'>
/** Answers "can this be done here?" for a list of equipment, including exercises ticked by hand. */
export function gymHas(equipment: Owned[]) {
  const mine = equipment.filter((e) => e.confirmed && !e.deleted)
  const types = new Set(mine.map((e) => e.type))
  const ticked = new Set(mine.flatMap((e) => e.exercise_ids))
  return (e: Exercise) => ticked.has(e.id) || isAvailable(e, types)
}

export function defaultRange(e: Exercise): Pick<PlanItem, 'rep_min' | 'rep_max'> {
  if (e.kind === 'time') return { rep_min: 30, rep_max: 60 }
  return e.muscle === 'abs' || e.muscle === 'forearms' ? { rep_min: 12, rep_max: 15 } : { rep_min: 10, rep_max: 12 }
}

/** An extra exercise. With cut, it is an exercise of the normal plan that gets fewer sets this month, and sets is what is left. */
export interface GoalChange extends FocusChange { cut?: true }
export interface GoalInput {
  muscles: Muscle[]
  planItems: PlanItem[]
  equipment: Owned[]
  settings: Pick<UserSettings, 'training_days'> & Partial<Pick<UserSettings, 'priority_muscles'>>
  /** Exercises the user asked for, and exercises to leave out */
  prefer?: string[]
  avoid?: string[]
}
export interface Goal {
  changes: GoalChange[]
  summary: string
  /** The goal with other exercises made shorter, when it does not fit without that. Only used if the user accepts. */
  shorter?: GoalChange[]
}

export const addedIn = (changes: GoalChange[]) => changes.filter((c) => !c.cut)
export const cutsIn = (changes: GoalChange[]) => changes.filter((c) => c.cut)
export const listText = (parts: string[]) => new Intl.ListFormat('en-GB').format(parts)

const planFor = (planItems: PlanItem[], weekday: number) => planItems.filter((p) => !p.deleted && p.weekday === weekday)
/** The normal plan with this month's shorter exercises. */
export const shortened = (planItems: PlanItem[], changes: GoalChange[]): PlanItem[] => planItems.map((p) => {
  const cut = changes.find((c) => c.cut && c.weekday === p.weekday && c.exercise_id === p.exercise_id)
  return cut && cut.sets < p.sets ? { ...p, sets: cut.sets } : p
})
/** Everything done on one day once the changes are in. */
const dayWith = (planItems: PlanItem[], changes: GoalChange[], weekday: number): Work[] =>
  [...shortened(planFor(planItems, weekday), changes), ...addedIn(changes).filter((c) => c.weekday === weekday)]

/** Pushdowns are in most plans already, so triceps gets the overhead movement first. */
const FIRST_CHOICE: Partial<Record<Muscle, string>> = { triceps: 'overhead_extension' }

/** Best first: the first choice, then new exercises, then those where weight can go up in small steps. */
function ranked(muscle: Muscle, input: GoalInput): Exercise[] {
  const has = gymHas(input.equipment)
  const planned = new Set(input.planItems.filter((p) => !p.deleted).map((p) => p.exercise_id))
  const score = (e: Exercise) => (e.id === FIRST_CHOICE[muscle] ? 0 : 4) + (planned.has(e.id) ? 2 : 0) + (e.kind === 'weight' ? 0 : 1)
  return allExercises().filter((e) => e.muscle === muscle && has(e) && !input.avoid?.includes(e.id)).sort((a, b) => score(a) - score(b))
}

function toChange(e: Exercise, weekday: number, planItems: PlanItem[]): GoalChange {
  const same = planItems.find((p) => !p.deleted && p.exercise_id === e.id)
  const { rep_min, rep_max } = same ?? defaultRange(e)
  return { weekday, exercise_id: e.id, sets: GOAL_SETS, rep_min, rep_max }
}

const onDay = (change: GoalChange, others: GoalChange[], planItems: PlanItem[]) => dayWith(planItems, others, change.weekday).some((i) => i.exercise_id === change.exercise_id)
const fits = (change: GoalChange, others: GoalChange[], planItems: PlanItem[]) =>
  !onDay(change, others, planItems) && minutesFor(dayWith(planItems, [...others, change], change.weekday)) <= MAX_MINUTES

/** Days that may get something extra: every training day that has a plan. */
const openDays = (planItems: PlanItem[], settings: GoalInput['settings']) => settings.training_days.filter((d) => planFor(planItems, d).length > 0)

/** Every possible extra exercise for a muscle, best first. What the user asked for is tried on all days before anything else. */
function candidates(muscle: Muscle, changes: GoalChange[], input: GoalInput): GoalChange[] {
  const { planItems, settings, prefer = [] } = input
  const used = (d: number) => Number(addedIn(changes).some((c) => c.weekday === d))
  const minutes = (d: number) => minutesFor(dayWith(planItems, changes, d))
  const days = openDays(planItems, settings).toSorted((a, b) => used(a) - used(b) || minutes(a) - minutes(b) || a - b)
  const onDays = (list: Exercise[]) => days.flatMap((d) => list.map((e) => toChange(e, d, planItems)))
  const options = ranked(muscle, input)
  return [...onDays(options.filter((e) => prefer.includes(e.id))), ...onDays(options.filter((e) => !prefer.includes(e.id)))]
    .filter((c) => !onDay(c, changes, planItems))
}

function addFor(muscle: Muscle, count: number, already: GoalChange[], input: GoalInput): GoalChange[] {
  const { planItems } = input
  const picked: GoalChange[] = []
  while (picked.length < count) {
    const all = [...already, ...picked]
    const next = candidates(muscle, all, input).find((c) => !picked.some((p) => p.exercise_id === c.exercise_id) && fits(c, all, planItems))
    if (!next) break
    picked.push(next)
  }
  // The best exercise goes on the earliest of the chosen days.
  const weekdays = picked.map((c) => c.weekday).sort((a, b) => a - b)
  const ordered = picked.map((c, i) => ({ ...c, weekday: weekdays[i] }))
  return ordered.every((c, i) => fits(c, [...already, ...ordered.filter((_, j) => j !== i)], planItems)) ? ordered : picked
}

/** What gets 1 set less so this day fits: the exercises with the most sets first, never the goal or a priority muscle. null when that is not enough. */
function cutsFor(weekday: number, changes: GoalChange[], { muscles, planItems, settings }: GoalInput): GoalChange[] | null {
  const keep = [...muscles, ...(settings.priority_muscles ?? [])]
  const over = (cuts: GoalChange[]) => minutesFor(dayWith(planItems, [...changes, ...cuts], weekday)) > MAX_MINUTES
  const options = planFor(planItems, weekday)
    .filter((p) => p.sets > 1 && !keep.includes(exercise(p.exercise_id).muscle) && !changes.some((c) => c.cut && c.weekday === weekday && c.exercise_id === p.exercise_id))
    .sort((a, b) => b.sets - a.sets || restSeconds(b.exercise_id) - restSeconds(a.exercise_id))
  const cuts: GoalChange[] = []
  for (const { exercise_id, sets, rep_min, rep_max } of options) {
    if (!over(cuts)) break
    cuts.push({ weekday, exercise_id, sets: sets - 1, rep_min, rep_max, cut: true })
  }
  return over(cuts) ? null : cuts
}

/** The same goal with 1 set less where a day is too long. null when nothing is too long, or when that is not enough. */
export function shorten(changes: GoalChange[], input: GoalInput): GoalChange[] | null {
  let out = changes
  for (const d of new Set(addedIn(changes).map((c) => c.weekday))) {
    const cuts = cutsFor(d, out, input)
    if (!cuts) return null
    out = [...out, ...cuts]
  }
  return out.length > changes.length ? out : null
}
/** A cut is only there to make room, so it goes when its extra exercise goes. */
export const withoutSpareCuts = (changes: GoalChange[]) => changes.filter((c) => !c.cut || addedIn(changes).some((a) => a.weekday === c.weekday))

/** One extra exercise for a muscle that has no room, with the fewest cuts. */
function makeRoom(muscle: Muscle, changes: GoalChange[], input: GoalInput): GoalChange[] {
  const ways = candidates(muscle, changes, input).flatMap((c) => {
    const cuts = cutsFor(c.weekday, [...changes, c], input)
    return cuts ? [[c, ...cuts]] : []
  })
  return ways.sort((a, b) => a.length - b.length)[0] ?? []
}

/** Proposes 1 or 2 extra exercises. The normal plan is never changed. */
export function buildGoal(input: GoalInput): Goal {
  const muscles = input.muscles.slice(0, MAX_ADDED)
  const training = input.planItems.filter((p) => !p.deleted && input.settings.training_days.includes(p.weekday))
  const weekly = setsPerMuscle(training)
  const changes: GoalChange[] = []
  const missing: Muscle[] = []
  for (const muscle of muscles) {
    const count = muscles.length > 1 || weekly[muscle] + MAX_ADDED * GOAL_SETS > PLENTY ? 1 : MAX_ADDED
    const added = addFor(muscle, count, changes, input)
    if (!added.length) missing.push(muscle)
    changes.push(...added)
  }
  const byDay = (list: GoalChange[]) => list.toSorted((a, b) => a.weekday - b.weekday)
  const roomier = missing.reduce((all, m) => [...all, ...makeRoom(m, all, input)], changes)
  return {
    changes: byDay(changes),
    summary: [changes.length ? describeGoal(byDay(changes)) : '', ...missing.map((m) => whyNothing(m, input))].filter(Boolean).join(' '),
    ...(roomier.length > changes.length ? { shorter: byDay(roomier) } : {}),
  }
}

function whyNothing(muscle: Muscle, input: GoalInput) {
  const name = muscleLabel(muscle)
  if (!ranked(muscle, input).length) {
    const why = ranked(muscle, { ...input, avoid: [] }).length ? 'you asked to leave out every exercise your gym has for it' : 'your gym list has no equipment for it'
    return `Nothing was added for ${name.toLowerCase()}, because ${why}.`
  }
  if (!openDays(input.planItems, input.settings).length) return `Nothing was added for ${name.toLowerCase()}, because no training day has a plan yet. Empty days stay empty.`
  return `Nothing was added for ${name.toLowerCase()}, because no training day has room within ${MAX_MINUTES} minutes.`
}

/** Like "Leg press and Calf raise on Monday" */
export function describeCuts(changes: GoalChange[]) {
  const cuts = cutsIn(changes)
  return listText([...new Set(cuts.map((c) => c.weekday))].map((d) => `${listText(cuts.filter((c) => c.weekday === d).map((c) => exercise(c.exercise_id).name))} on ${WEEKDAYS[d]}`))
}
export function describeGoal(changes: GoalChange[]) {
  const parts = addedIn(changes).map((c) => `${exercise(c.exercise_id).name} on ${WEEKDAYS[c.weekday]}`)
  const rest = cutsIn(changes).length ? `To make room, there is 1 set less of ${describeCuts(changes)}. Your normal plan returns when the month ends.` : 'Your normal plan stays the same.'
  return `Adds ${parts.join(' and ')}, ${GOAL_SETS} sets each. ${rest}`
}

/** Everything wrong with a proposal, in plain words. Used for edits and for AI answers. */
export function checkGoal(changes: GoalChange[], { muscles, planItems, equipment, settings }: GoalInput): string[] {
  const has = gymHas(equipment)
  const problems = new Set<string>()
  const added = addedIn(changes)
  if (muscles.length < 1 || muscles.length > MAX_ADDED) problems.add('Pick 1 or 2 muscles.')
  if (!added.length) problems.add('Add at least one exercise.')
  if (added.length > MAX_ADDED) problems.add(`Add at most ${MAX_ADDED} exercises.`)
  added.forEach((c, i) => {
    if (!hasExercise(c.exercise_id)) { problems.add(`"${c.exercise_id}" is not an exercise in the app.`); return }
    const e = exercise(c.exercise_id)
    const day = WEEKDAYS[c.weekday]
    if (!Number.isInteger(c.weekday) || c.weekday < 1 || c.weekday > 7) { problems.add(`${e.name} has no valid day.`); return }
    if (!muscles.some((m) => e.works[m] === 1)) problems.add(`${e.name} does not train the goal directly.`)
    if (!has(e)) problems.add(`Your gym list has nothing for ${e.name}.`)
    if (!settings.training_days.includes(c.weekday)) problems.add(`${day} is a day off.`)
    if (c.sets !== GOAL_SETS) problems.add(`${e.name} needs ${GOAL_SETS} sets.`)
    if (!validRange(c)) problems.add(`The range for ${e.name} is not valid.`)
    if ([...planFor(planItems, c.weekday), ...added.slice(0, i).filter((o) => o.weekday === c.weekday)].some((o) => o.exercise_id === c.exercise_id)) problems.add(`${e.name} is already on ${day}.`)
    const minutes = minutesFor(dayWith(planItems, changes, c.weekday))
    if (minutes > MAX_MINUTES) problems.add(`${day} would take about ${minutes} minutes. The limit is ${MAX_MINUTES}.`)
  })
  const cuts = cutsIn(changes)
  cuts.forEach((c, i) => {
    const e = exercise(c.exercise_id)
    const planned = planFor(planItems, c.weekday).find((p) => p.exercise_id === c.exercise_id)
    const twice = cuts.slice(0, i).some((o) => o.weekday === c.weekday && o.exercise_id === c.exercise_id)
    if (!planned || twice || c.sets < 1 || c.sets !== planned.sets - 1) problems.add(`The shorter ${e.name} no longer matches your plan.`)
    if ([...muscles, ...(settings.priority_muscles ?? [])].includes(e.muscle)) problems.add(`${e.name} trains a muscle you want more of, so it keeps its sets.`)
  })
  return [...problems]
}

/** Same limits as the database. */
export const validRange = ({ rep_min, rep_max }: Pick<PlanItem, 'rep_min' | 'rep_max'>) =>
  Number.isInteger(rep_min) && Number.isInteger(rep_max) && rep_min >= 1 && rep_min <= rep_max && rep_max <= 600

/** Share of planned sets done in the last 4 weeks, or null with less than a week of history. */
export function attendance({ date, planItems, focuses, settings, sets }: {
  date: string; planItems: PlanItem[]; focuses: Focus[]; sets: SetRow[]; settings: Pick<UserSettings, 'training_days' | 'day_overrides' | 'comeback_start'>
}) {
  const from = addDays(date, -28)
  const done = sets.filter((s) => !s.deleted && s.status !== 'skipped' && s.local_date >= from && s.local_date < date)
  const first = done.map((s) => s.local_date).sort()[0]
  if (!first || daysBetween(first, date) < 7) return null
  let planned = 0
  for (let d = first; d < date; d = addDays(d, 1)) planned += dayPlan({ date: d, planItems, focuses, settings }).items.reduce((n, i) => n + i.sets, 0)
  return planned ? done.length / planned : null
}
