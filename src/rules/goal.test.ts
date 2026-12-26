import { describe, expect, it } from 'vitest'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import { exercise } from '@/data/exercises'
import type { Equipment, FocusChange, Muscle, PlanItem, SetRow } from '@/data/types'
import { addDays } from '@/lib/dates'
import { addedIn, attendance, buildGoal, checkGoal, cutsIn, gymHas, minutesFor, restSeconds, shorten, withoutSpareCuts, type GoalChange, type GoalInput } from './goal'

const row = { user_id: 'u', updated_at: '', deleted: false }
const plan = BASE_PLAN.map((p, i): PlanItem => ({ ...row, ...p, id: String(i), position: i }))
const machine = (type: string, exercise_ids: string[] = []): Equipment => ({ ...row, id: type, type, name: type, note: '', photo_path: null, exercise_ids, confirmed: true })
const gym = STARTING_EQUIPMENT.map((t) => machine(t))
const input = (muscles: Muscle[], o: Partial<GoalInput> = {}): GoalInput => ({ muscles, planItems: plan, equipment: gym, settings: { training_days: [1, 2, 4, 5] }, ...o })
const picks = (i: GoalInput) => buildGoal(i).changes.map((c) => [c.weekday, c.exercise_id])
const add = (weekday: number, exercise_id: string, o: Partial<FocusChange> = {}): FocusChange => ({ weekday, exercise_id, sets: 3, rep_min: 12, rep_max: 15, ...o })

describe('estimated minutes', () => {
  it('counts warm up, set up, sets and the rest between sets', () => {
    // 480 + 90 + 4 * 40 + 3 * 150 seconds
    expect(minutesFor([{ exercise_id: 'bench_press', sets: 4 }])).toBe(20)
    expect(minutesFor([])).toBe(0)
  })
  it('gives realistic days for the normal plan', () => {
    expect([1, 2, 4, 5].map((d) => minutesFor(plan.filter((p) => p.weekday === d)))).toEqual([55, 48, 49, 46])
  })
  it('rests longer for heavy lifts', () => {
    expect(['leg_press', 'smith_squat', 'shoulder_press', 'cable_row', 'lat_pulldown', 'leg_curl', 'plank'].map(restSeconds)).toEqual([150, 150, 120, 120, 120, 90, 60])
  })
})

describe('monthly goal', () => {
  it.each<[Muscle, [number, string][]]>([
    ['abs', [[2, 'cable_crunch'], [5, 'leg_raise']]],
    ['chest', [[2, 'incline_press'], [5, 'cable_fly']]],
    ['triceps', [[2, 'overhead_extension'], [5, 'vbar_pushdown']]],
    ['forearms', [[2, 'wrist_curl'], [5, 'reverse_wrist_curl']]],
    // Legs have 29 sets a week already, so one extra exercise is enough.
    ['legs', [[5, 'smith_squat']]],
  ])('%s goes on the shortest days, with new exercises first', (muscle, expected) => {
    expect(picks(input([muscle]))).toEqual(expected)
  })
  it('never breaks its own rules, for any muscles and training days', () => {
    const all: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'legs']
    for (const training_days of [[1, 2, 4, 5], [1, 3, 5], [4], [2, 4, 6, 7], []]) for (const a of all) for (const b of all) {
      const i = input(a === b ? [a] : [a, b], { settings: { training_days } })
      const { changes, summary } = buildGoal(i)
      expect(changes.length ? checkGoal(changes, i) : []).toEqual([])
      expect(summary).not.toBe('')
    }
  })
  it('gives two muscles one exercise each, on different days', () => {
    const changes = buildGoal(input(['abs', 'triceps'])).changes
    expect(changes.map((c) => exercise(c.exercise_id).muscle).sort()).toEqual(['abs', 'triceps'])
    expect(new Set(changes.map((c) => c.weekday)).size).toBe(2)
  })
  it('takes any muscle on any training day', () => {
    // Without the leg days, legs go on the two days for the upper body.
    expect(picks(input(['legs'], { settings: { training_days: [1, 4] } }))).toEqual([[1, 'smith_squat'], [4, 'calf_raise']])
    expect(picks(input(['abs'], { settings: { training_days: [4] } }))).toEqual([[4, 'cable_crunch'], [4, 'leg_raise']])
  })
  it('says so when no training day has a plan', () => {
    expect(buildGoal(input(['legs'], { settings: { training_days: [3, 6] } }))).toEqual({ changes: [], summary: 'Nothing was added for legs, because no training day has a plan yet. Empty days stay empty.' })
  })
  it('only uses what the gym has', () => {
    expect(picks(input(['forearms'], { equipment: [] }))).toEqual([])
    expect(picks(input(['forearms'], { equipment: [machine('other', ['wrist_curl'])] }))).toEqual([[5, 'wrist_curl']])
  })
  it('adds nothing when every day is full', () => {
    const full = plan.map((p) => ({ ...p, sets: 10 }))
    expect(buildGoal(input(['abs'], { planItems: full }))).toMatchObject({ changes: [], summary: expect.stringContaining('75 minutes') })
  })
})

describe('what the user asked for', () => {
  it('puts asked exercises first, on days where they are new', () => {
    expect(picks(input(['abs'], { prefer: ['leg_raise'] }))).toEqual([[2, 'leg_raise'], [5, 'cable_crunch']])
    expect(picks(input(['abs'], { prefer: ['russian_twist', 'plank'] })).map(([, id]) => id).sort()).toEqual(['plank', 'russian_twist'])
    expect(picks(input(['abs'], { prefer: ['hack_squat', 'cable_fly'] }))).toEqual(picks(input(['abs'])))
  })
  it('leaves out what the user does not want, even when it was also asked for', () => {
    expect(picks(input(['abs'], { prefer: ['cable_crunch'], avoid: ['cable_crunch'] })).flat()).not.toContain('cable_crunch')
    expect(buildGoal(input(['forearms'], { avoid: ['wrist_curl', 'reverse_wrist_curl'] })).summary).toContain('asked to leave out every exercise')
  })
})

describe('making room', () => {
  const tight = (o: Partial<GoalInput> = {}) => input(['abs'], { settings: { training_days: [1, 2, 4, 5], priority_muscles: ['chest', 'back', 'biceps'] }, ...o })
  /** Thursday takes 73 minutes here, so an extra exercise only fits when others get shorter. */
  const busy = plan.map((p) => (p.weekday === 4 && p.exercise_id !== 'chest_fly' ? { ...p, sets: 5 } : p))
  it('offers 1 set less of the largest other exercises, and changes nothing by itself', () => {
    const only4 = tight({ planItems: busy, settings: { training_days: [4], priority_muscles: ['chest', 'back', 'biceps'] } })
    const { changes, summary, shorter } = buildGoal(only4)
    expect(changes).toEqual([])
    expect(summary).toContain('no training day has room')
    expect(shorter).toBeDefined()
    expect(addedIn(shorter!)).toMatchObject([{ weekday: 4, exercise_id: 'cable_crunch', sets: 3 }])
    expect(cutsIn(shorter!).map((c) => [c.exercise_id, c.sets])).toEqual([['lateral_raise', 4], ['overhead_extension', 4]])
    expect(checkGoal(shorter!, only4)).toEqual([])
  })
  it('gives no offer when 1 set less is not enough', () => {
    expect(buildGoal(tight({ planItems: plan.map((p) => ({ ...p, sets: 10 })) })).shorter).toBeUndefined()
  })
  it('never offers something that breaks a rule', () => {
    const all: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'legs']
    for (const sets of [4, 5, 6, 7]) for (const a of all) for (const b of all) {
      const i = tight({ planItems: plan.map((p) => ({ ...p, sets })), muscles: a === b ? [a] : [a, b] })
      const { shorter } = buildGoal(i)
      if (shorter) expect(checkGoal(shorter, i)).toEqual([])
    }
  })
  it('helps when an edit makes a day too long', () => {
    const i = tight({ planItems: busy, settings: { training_days: [2, 4], priority_muscles: [] } })
    const edited = [add(4, 'cable_crunch')]
    expect(checkGoal(edited, i).join(' ')).toContain('The limit is 75')
    const fixed = shorten(edited, i)!
    expect(checkGoal(fixed, i)).toEqual([])
    expect(shorten([add(2, 'cable_crunch')], i)).toBeNull()
    expect(withoutSpareCuts(fixed.filter((c) => c.cut || c.weekday !== 4))).toEqual([])
  })
  it('finds a cut that no longer matches the plan or takes from a priority muscle', () => {
    const cut = (exercise_id: string, sets: number): GoalChange => ({ ...add(4, exercise_id), sets, cut: true })
    const problems = (c: GoalChange) => checkGoal([add(4, 'cable_crunch'), c], tight()).join(' ')
    expect(problems(cut('lateral_raise', 2))).toBe('')
    expect(problems(cut('lateral_raise', 1))).toContain('no longer matches')
    expect(problems(cut('plank', 2))).toContain('no longer matches')
    expect(problems(cut('hammer_curl', 2))).toContain('keeps its sets')
  })
})

describe('checking a goal', () => {
  const problems = (changes: FocusChange[], muscles: Muscle[] = ['abs'], o: Partial<GoalInput> = {}) => checkGoal(changes, input(muscles, o))
  it.each<[string, FocusChange[], Muscle[], string]>([
    ['a day off', [add(7, 'cable_crunch')], ['abs'], 'Sunday is a day off'],
    ['missing equipment', [add(1, 'hack_squat')], ['legs'], 'nothing for Hack squat'],
    ['an exercise already there', [add(2, 'plank')], ['abs'], 'already on Tuesday'],
    ['the same exercise twice', [add(4, 'cable_crunch'), add(4, 'cable_crunch')], ['abs'], 'already on Thursday'],
    ['an unknown exercise', [add(4, 'moon_walk')], ['abs'], 'not an exercise'],
    ['another muscle', [add(4, 'cable_fly')], ['abs'], 'does not train the goal'],
    ['a wrong number of sets', [add(4, 'cable_crunch', { sets: 5 })], ['abs'], 'needs 3 sets'],
    ['a wrong range', [add(4, 'cable_crunch', { rep_min: 20 })], ['abs'], 'range'],
    ['too many exercises', [add(2, 'cable_crunch'), add(4, 'leg_raise'), add(1, 'leg_raise')], ['abs'], 'at most 2'],
    ['nothing at all', [], ['abs'], 'at least one'],
  ])('finds %s', (_, changes, muscles, text) => expect(problems(changes, muscles).join(' ')).toContain(text))
  it('is happy with legs on a day for the upper body, and with more work on any training day', () => {
    expect(problems([add(1, 'smith_squat')], ['legs'])).toEqual([])
    expect(problems([add(4, 'cable_crunch'), add(5, 'cable_crunch')])).toEqual([])
  })
  it('finds a day over 75 minutes', () => {
    const long = plan.map((p) => (p.weekday === 4 ? { ...p, sets: 8 } : p))
    expect(problems([add(4, 'cable_crunch')], ['abs'], { planItems: long }).join(' ')).toMatch(/Thursday would take about \d+ minutes/)
  })
})

it('counts exercises ticked by hand, but not equipment waiting for a check', () => {
  expect(gymHas([machine('other', ['hack_squat'])])(exercise('hack_squat'))).toBe(true)
  expect(gymHas([{ ...machine('hack_squat'), confirmed: false }])(exercise('hack_squat'))).toBe(false)
})

it('measures how much of the plan was done', () => {
  const settings = { training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null }
  const done = (date: string, n: number) => Array.from({ length: n }, (_, i) => ({ ...row, id: `${date}${i}`, local_date: date, status: 'done' }) as SetRow)
  const share = (sets: SetRow[], date = '2027-02-01') => attendance({ date, planItems: plan, focuses: [], settings, sets })
  expect(share([])).toBeNull()
  expect(share(done(addDays('2027-02-01', -3), 10))).toBeNull()
  // One full week is 72 sets.
  expect(share(done('2027-01-25', 24))).toBeCloseTo(1 / 3)
})
