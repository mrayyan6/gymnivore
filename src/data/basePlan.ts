import type { FocusChange } from './types'
import type { EquipmentType } from './exercises'

const day = (weekday: number, rows: [string, number, number, number][]): FocusChange[] =>
  rows.map(([exercise_id, sets, rep_min, rep_max]) => ({ weekday, exercise_id, sets, rep_min, rep_max }))

/** The example plan of a new account: upper body and legs, twice a week each, 72 sets. Timed exercises use seconds. */
export const BASE_PLAN: FocusChange[] = [
  ...day(1, [['bench_press', 4, 6, 8], ['lat_pulldown', 3, 8, 12], ['shoulder_press', 3, 8, 12], ['cable_row', 3, 8, 12], ['incline_db_curl', 3, 10, 12], ['pushdown', 3, 10, 12]]),
  ...day(2, [['back_squat', 3, 6, 10], ['romanian_deadlift', 3, 8, 12], ['leg_extension', 3, 12, 15], ['leg_curl', 3, 10, 12], ['calf_raise', 3, 12, 15], ['plank', 3, 30, 60]]),
  ...day(4, [['incline_db_press', 3, 8, 12], ['chest_supported_row', 3, 8, 12], ['chest_fly', 3, 12, 15], ['lateral_raise', 3, 12, 15], ['hammer_curl', 3, 10, 12], ['overhead_extension', 3, 10, 12]]),
  ...day(5, [['leg_press', 3, 8, 12], ['hip_thrust', 3, 8, 12], ['leg_extension', 2, 12, 15], ['leg_curl', 3, 10, 12], ['calf_raise', 3, 12, 15], ['knee_raise', 3, 10, 15]]),
]

/** Days without a plan have a plain name too, because the user can fill them. */
export const DAY_NAMES = ['', 'Upper body', 'Legs', 'Workout', 'Upper body', 'Legs', 'Workout', 'Workout']
export const WEEKDAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** What a normal gym has. The user can change it on the equipment screen. */
export const STARTING_EQUIPMENT: EquipmentType[] = ['calf_machine', 'leg_press', 'leg_extension', 'leg_curl', 'smith_machine', 'squat_rack', 'knee_raise_station', 'pullup_bar', 'lat_pulldown', 'cable_row', 'cable_station', 'chest_fly_machine', 'chest_press_machine', 'shoulder_press_machine', 'flat_bench', 'incline_bench', 'barbell', 'ez_bar', 'dumbbells']
