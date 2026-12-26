import type { Muscle } from './types'

export const MUSCLES: { id: Muscle; label: string }[] = [
  { id: 'chest', label: 'Chest' }, { id: 'back', label: 'Back' }, { id: 'shoulders', label: 'Shoulders' }, { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' }, { id: 'forearms', label: 'Forearms' }, { id: 'abs', label: 'Abs' }, { id: 'legs', label: 'Legs' },
]

export const EQUIPMENT_TYPES = {
  calf_machine: 'Calf raise machine', leg_press: 'Leg press', leg_extension: 'Leg extension', leg_curl: 'Leg curl',
  smith_machine: 'Smith machine (guided bar)', squat_rack: 'Squat rack', knee_raise_station: 'Knee raise station', pullup_bar: 'Pull up bar',
  lat_pulldown: 'Lat pulldown', cable_row: 'Seated cable row', chest_supported_row: 'Chest supported row machine',
  preacher_machine: 'Preacher curl machine', cable_station: 'Dual cable station', chest_fly_machine: 'Chest fly machine',
  chest_press_machine: 'Chest press machine', shoulder_press_machine: 'Shoulder press machine', dip_machine: 'Dip machine',
  flat_bench: 'Flat bench', incline_bench: 'Incline bench', decline_bench: 'Decline bench', barbell: 'Barbell', ez_bar: 'EZ bar', dumbbells: 'Dumbbells',
  hip_thrust_machine: 'Hip thrust machine', hip_adductor: 'Inner and outer thigh machine', back_extension: 'Back extension bench', hack_squat: 'Hack squat',
} as const
export type EquipmentType = keyof typeof EQUIPMENT_TYPES

export interface Exercise {
  id: string
  name: string
  /** Group it is shown under */
  muscle: Muscle
  kind: 'weight' | 'bodyweight' | 'time'
  /** How the logged weight is meant: each hand, or everything together */
  load: 'per hand' | 'total' | 'added' | 'none'
  perSide?: boolean
  /** Smallest weight jump in kg */
  step: number
  /** Sets counted per muscle: 1 direct, 0.5 helping */
  works: Partial<Record<Muscle, number>>
  /** Any one of these is enough. Empty means no equipment. */
  needs: EquipmentType[]
  /** Names used in a FitNotes export */
  aliases?: string[]
}

type Opt = Partial<Pick<Exercise, 'kind' | 'load' | 'perSide' | 'step' | 'aliases'>>
const ex = (id: string, name: string, muscle: Muscle, needs: EquipmentType[], helps: Muscle[] = [], o: Opt = {}): Exercise => {
  const kind = o.kind ?? 'weight'
  const perHand = needs.length === 1 && needs[0] === 'dumbbells'
  return {
    id, name, muscle, kind, needs,
    load: o.load ?? (kind === 'time' ? 'none' : kind === 'bodyweight' ? 'added' : perHand ? 'per hand' : 'total'),
    step: o.step ?? 2.5,
    works: { [muscle]: 1, ...Object.fromEntries(helps.map((m) => [m, 0.5])) },
    ...(o.perSide ? { perSide: true } : {}), ...(o.aliases ? { aliases: o.aliases } : {}),
  }
}

export const EXERCISES: Exercise[] = [
  // Legs
  ex('calf_raise', 'Calf raise', 'legs', ['calf_machine', 'smith_machine'], [], { aliases: ['Seated Calf Raise Machine'] }),
  ex('leg_press', 'Leg press', 'legs', ['leg_press'], [], { step: 5, aliases: ['Leg Press'] }),
  ex('leg_extension', 'Leg extension', 'legs', ['leg_extension'], [], { step: 5, aliases: ['Leg Extension Machine'] }),
  ex('leg_curl', 'Hamstring curl', 'legs', ['leg_curl'], [], { step: 5, aliases: ['Lying Leg Curl Machine'] }),
  ex('smith_squat', 'Smith machine squat', 'legs', ['smith_machine'], []),
  ex('back_squat', 'Barbell squat', 'legs', ['squat_rack']),
  ex('hack_squat', 'Hack squat', 'legs', ['hack_squat'], [], { step: 5 }),
  ex('romanian_deadlift', 'Romanian deadlift', 'legs', ['barbell', 'dumbbells', 'smith_machine'], ['back'], { load: 'total' }),
  ex('hip_thrust', 'Hip thrust', 'legs', ['hip_thrust_machine', 'smith_machine', 'barbell'], [], { step: 5 }),
  ex('hip_adduction', 'Inner thigh machine', 'legs', ['hip_adductor'], [], { step: 5 }),
  // Chest
  ex('incline_press', 'Incline press (guided bar)', 'chest', ['smith_machine', 'incline_bench'], ['triceps', 'shoulders'], { aliases: ['Incline Barbell Bench Press'] }),
  ex('bench_press', 'Bench press', 'chest', ['flat_bench', 'smith_machine'], ['triceps', 'shoulders'], { aliases: ['Flat Barbell Bench Press'] }),
  ex('incline_db_press', 'Incline dumbbell press', 'chest', ['dumbbells'], ['triceps', 'shoulders'], { aliases: ['Incline Dumbbell Bench Press'] }),
  ex('chest_fly', 'Chest fly machine', 'chest', ['chest_fly_machine'], [], { step: 5, aliases: ['Seated Machine Fly'] }),
  ex('cable_fly', 'Cable fly', 'chest', ['cable_station']),
  ex('chest_press_machine', 'Chest press machine', 'chest', ['chest_press_machine'], ['triceps', 'shoulders'], { step: 5 }),
  ex('push_up', 'Push up', 'chest', [], ['triceps', 'shoulders'], { kind: 'bodyweight' }),
  // Back
  ex('lat_pulldown', 'Lat pulldown', 'back', ['lat_pulldown', 'cable_station'], ['biceps'], { step: 5, aliases: ['Lat Pulldown'] }),
  ex('cable_row', 'Seated cable row', 'back', ['cable_row', 'cable_station'], ['biceps', 'shoulders'], { step: 5, aliases: ['Seated Cable Row'] }),
  ex('pendlay_row', 'Pendlay row', 'back', ['barbell'], ['biceps', 'shoulders'], { aliases: ['Pendlay Row'] }),
  ex('chest_supported_row', 'Chest supported row', 'back', ['chest_supported_row', 'incline_bench'], ['biceps', 'shoulders'], { step: 5 }),
  ex('straight_arm_pulldown', 'Straight arm pulldown', 'back', ['cable_station', 'lat_pulldown']),
  ex('pull_up', 'Pull up', 'back', ['pullup_bar'], ['biceps'], { kind: 'bodyweight' }),
  ex('back_extension', 'Back extension', 'back', ['back_extension'], ['legs'], { kind: 'bodyweight' }),
  // Shoulders
  ex('shoulder_press', 'Shoulder press machine', 'shoulders', ['shoulder_press_machine'], ['triceps'], { step: 5 }),
  ex('db_shoulder_press', 'Dumbbell shoulder press', 'shoulders', ['dumbbells'], ['triceps']),
  ex('lateral_raise', 'Lateral raise', 'shoulders', ['dumbbells'], [], { aliases: ['Seated Dumbbell Lateral Raise'] }),
  ex('rear_delt_fly', 'Rear delt fly', 'shoulders', ['dumbbells'], ['back']),
  ex('face_pull', 'Face pull', 'shoulders', ['cable_station'], ['back']),
  // Biceps
  ex('incline_db_curl', 'Incline dumbbell curl', 'biceps', ['dumbbells'], [], { aliases: ['Seated Incline Dumbbell Curl'] }),
  ex('preacher_curl', 'Preacher curl', 'biceps', ['preacher_machine'], [], { step: 4, load: 'total', aliases: ['Dumbbell Preacher Curl', 'EZ-Bar Preacher Curl'] }),
  ex('hammer_curl', 'Hammer curl', 'biceps', ['dumbbells'], ['forearms'], { aliases: ['Dumbbell Hammer Curl'] }),
  ex('barbell_curl', 'Barbell curl', 'biceps', ['barbell', 'ez_bar']),
  ex('cable_curl', 'Cable curl', 'biceps', ['cable_station']),
  // Triceps
  ex('overhead_extension', 'Overhead rope extension', 'triceps', ['cable_station'], [], { step: 4, aliases: ['Cable Overhead Triceps Extension'] }),
  ex('pushdown', 'Rope pushdown', 'triceps', ['cable_station'], [], { step: 5, aliases: ['Rope Push Down'] }),
  ex('vbar_pushdown', 'Bar pushdown', 'triceps', ['cable_station'], [], { step: 5, aliases: ['V-Bar Push Down'] }),
  ex('reverse_pushdown', 'Reverse grip pushdown', 'triceps', ['cable_station'], [], { step: 5 }),
  ex('dip_machine', 'Dip machine', 'triceps', ['dip_machine'], ['chest'], { step: 5 }),
  // Forearms
  ex('wrist_curl', 'Wrist curl', 'forearms', ['dumbbells']),
  ex('reverse_wrist_curl', 'Reverse wrist curl', 'forearms', ['dumbbells']),
  // Abs
  ex('knee_raise', 'Hanging knee raise', 'abs', ['knee_raise_station', 'pullup_bar'], [], { kind: 'bodyweight', step: 1, aliases: ['Hanging Knee Raise'] }),
  ex('leg_raise', 'Hanging leg raise', 'abs', ['knee_raise_station', 'pullup_bar'], [], { kind: 'bodyweight', step: 1, aliases: ['Hanging Leg Raise'] }),
  ex('decline_situp', 'Decline sit up', 'abs', ['decline_bench', 'flat_bench'], [], { kind: 'bodyweight', aliases: ['Decline Crunch'] }),
  ex('plank', 'Plank', 'abs', [], [], { kind: 'time', aliases: ['Plank'] }),
  ex('dead_bug', 'Dead bug', 'abs', [], [], { kind: 'bodyweight', perSide: true }),
  ex('russian_twist', 'Russian twist', 'abs', [], [], { kind: 'bodyweight', perSide: true }),
  ex('cable_crunch', 'Cable crunch', 'abs', ['cable_station'], [], { step: 5, aliases: ['Cable Crunch'] }),
]

const builtIn = new Map(EXERCISES.map((e) => [e.id, e]))
/** Exercises the user added, see src/data/own.ts. Removed ones keep their name for the history. */
let own: { all: Map<string, Exercise>; shown: Exercise[] } = { all: new Map(), shown: [] }
export const setOwnExercises = (list: { exercise: Exercise; removed: boolean }[]) => { own = { all: new Map(list.map((o) => [o.exercise.id, o.exercise])), shown: list.filter((o) => !o.removed).map((o) => o.exercise) } }
/** The built in ones and the user's own, for every list to choose from */
export const allExercises = (): Exercise[] => [...EXERCISES, ...own.shown]
export const exercise = (id: string): Exercise => builtIn.get(id) ?? own.all.get(id) ?? ex(id, id.startsWith('my_') ? 'Your own exercise' : id.replaceAll('_', ' '), 'abs', [])
/** Built in or the user's own */
export const hasExercise = (id: string) => builtIn.has(id) || own.all.has(id)
/** The AI on the server only knows these. */
export const isBuiltIn = (id: string) => builtIn.has(id)
export const muscleLabel = (m: Muscle) => MUSCLES.find((x) => x.id === m)!.label
/** Exercises that can be done with one type of equipment */
export const exercisesFor = (type: string) => allExercises().filter((e) => (e.needs as string[]).includes(type))
/** Can this be done with what the gym has? */
export const isAvailable = (e: Exercise, owned: ReadonlySet<string>) => e.needs.length === 0 || e.needs.some((n) => owned.has(n))
