// Row types match the database column names exactly, so sync can copy rows as they are.
export interface Row { id: string; user_id: string; updated_at: string; deleted: boolean }

export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'legs'
export type Theme = 'system' | 'light' | 'dark'

export interface UserSettings extends Row {
  display_name: string
  height_cm: number | null
  birth_year: number | null
  sex: 'male' | 'female' | null
  goal_mode: 'gain' | 'maintain' | 'lose'
  kcal_target: number | null
  /** When the calorie target last changed. A new change is offered after 14 days. */
  kcal_target_set_on: string | null
  protein_target_g: number | null
  priority_muscles: Muscle[]
  /** 1 is Monday, 7 is Sunday */
  training_days: number[]
  /** One day only changes. Key is YYYY-MM-DD. Value is a plan weekday to do that day, or 0 for a rest day. */
  day_overrides: Record<string, number>
  /** First day of the three step return after a break, or null */
  comeback_start: string | null
  /** Working weight per exercise id, confirmed by the user */
  start_weights: Record<string, number>
  /** Smallest weight jump per exercise id, when it differs from the exercise default */
  weight_steps: Record<string, number>
  /** YouTube video id per exercise id, chosen by the user */
  videos: Record<string, string>
  theme: Theme
  /** Only food, no gym. Missing means false. */
  food_only?: boolean
}
export interface Equipment extends Row {
  type: string; name: string; note: string; photo_path: string | null; exercise_ids: string[]; confirmed: boolean
}
export interface PlanItem extends Row {
  weekday: number; position: number; exercise_id: string; sets: number
  /** Reps, or seconds for timed exercises */
  rep_min: number; rep_max: number
}
export interface FocusChange {
  weekday: number; exercise_id: string; sets: number; rep_min: number; rep_max: number
  /** An exercise of the normal plan that gets fewer sets this month. `sets` is what is left. */
  cut?: true
}
export interface Focus extends Row {
  month: string; request_text: string; muscles: Muscle[]; changes: FocusChange[]; summary: string; status: 'active' | 'cancelled'
}
export interface Workout extends Row {
  local_date: string; plan_weekday: number | null; focus_id: string | null; source: 'app' | 'fitnotes'; note: string; finished_at: string | null
}
export interface SetRow extends Row {
  workout_id: string; local_date: string; exercise_id: string; set_no: number
  planned_weight_kg: number | null; planned_reps: number | null
  weight_kg: number | null
  /** Reps, or seconds for timed exercises */
  reps: number | null
  /** Rep range it was done for, like "8-12". A lift with two ranges has two separate targets. */
  rep_range: string | null
  /** Could you do more? 0 no, 1 one or two, 2 three or more */
  effort: 0 | 1 | 2 | null
  status: 'done' | 'changed' | 'skipped'
  /** Imported rows with a made up weight. Kept in history, ignored for progress. */
  placeholder: boolean
  done_at: string | null
}
export interface Food extends Row {
  name: string; portion_label: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number | null; fat_g: number | null
  /** Set when it came from a packet that was scanned */
  barcode?: string | null
}
export interface FoodEntry extends Row {
  local_date: string; name: string; food_id: string | null; quantity: number
  kcal: number | null; kcal_low: number | null; kcal_high: number | null; protein_g: number | null
  /** Empty means unknown. */
  carbs_g?: number | null; fat_g?: number | null
  source: 'photo' | 'text' | 'saved' | 'manual'; photo_path: string | null; eaten_at: string | null
}
export interface BodyLog extends Row { local_date: string; weight_kg: number | null; waist_cm: number | null }
export interface WidgetSnapshot extends Row { days: Record<string, unknown> }
export interface WidgetToken extends Row { label: string; token_hash: string }

export type ActivityKind = 'football' | 'run' | 'walk' | 'cycle' | 'swim' | 'other' | 'steps'
/** Movement outside the gym. Steps are one row for a whole day. */
export interface Activity extends Row {
  local_date: string; kind: ActivityKind; minutes: number | null; km: number | null; steps: number | null
  /** As a watch counted it. Our own estimate is worked out when it is shown. */
  kcal: number | null
  source: 'manual' | 'photo' | 'health'
}
/** An exercise the user added. Its exercise id is "my_" and the id without dashes. */
export interface OwnExercise extends Row {
  name: string; muscle: Muscle; helps: Muscle[]; needs: string[]; kind: 'weight' | 'bodyweight' | 'time'; load: 'per hand' | 'total' | 'added' | 'none'
  per_side: boolean; step: number
  guide: { steps?: string[]; mistakes?: string[]; feel?: string }
  figure: Record<string, unknown> | null
}

export interface Tables {
  user_settings: UserSettings; equipment: Equipment; plan_items: PlanItem; focuses: Focus; workouts: Workout; sets: SetRow
  foods: Food; food_entries: FoodEntry; body_logs: BodyLog; widget_snapshots: WidgetSnapshot; widget_tokens: WidgetToken
  activities: Activity; my_exercises: OwnExercise
}
export type TableName = keyof Tables
/** Parents come first, so a push never sends a set before its workout. */
export const TABLES: TableName[] = ['user_settings', 'equipment', 'plan_items', 'focuses', 'workouts', 'sets', 'foods', 'food_entries', 'body_logs', 'widget_snapshots', 'widget_tokens', 'activities', 'my_exercises']
