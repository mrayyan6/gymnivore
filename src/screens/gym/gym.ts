import { EQUIPMENT_TYPES, allExercises, exercise, exercisesFor, type EquipmentType, type Exercise } from '@/data/exercises'
import type { Equipment } from '@/data/types'
import { gymHas } from '@/rules/goal'

/** Same limits as the database. */
export const NAME_MAX = 80, NOTE_MAX = 300, TICKS_MAX = 40
export const OTHER = 'other'
export const TYPES = Object.keys(EQUIPMENT_TYPES) as EquipmentType[]
export const typeLabel = (type: string) => (type in EQUIPMENT_TYPES ? EQUIPMENT_TYPES[type as EquipmentType] : null)

/** What one piece of equipment is good for, including exercises ticked by hand. */
export function exercisesOn({ type, exercise_ids }: Pick<Equipment, 'type' | 'exercise_ids'>): Exercise[] {
  const ids = new Set([...exercisesFor(type).map((e) => e.id), ...exercise_ids])
  return allExercises().filter((e) => ids.has(e.id))
}

/** Planned exercises that would no longer be possible without this one. */
export function lostWithout(id: string, equipment: Equipment[], plannedIds: string[]): Exercise[] {
  const before = gymHas(equipment), after = gymHas(equipment.filter((e) => e.id !== id))
  return [...new Set(plannedIds)].map(exercise).filter((e) => before(e) && !after(e))
}

/** Other names people use for the same thing. */
const ALSO: Partial<Record<EquipmentType, string>> = {
  leg_curl: 'hamstring curl lying seated', smith_machine: 'smith hanging supported squat', knee_raise_station: 'captains chair abs hanging tower', pullup_bar: 'pullup chin',
  lat_pulldown: 'lats pull down', cable_row: 'low rowing', chest_supported_row: 't tbar', preacher_machine: 'spider scott', cable_station: 'cables crossover pulley functional trainer tricep pushdown rope',
  chest_fly_machine: 'pec deck butterfly', chest_press_machine: 'bench', shoulder_press_machine: 'overhead', dip_machine: 'tricep dips', flat_bench: 'press', incline_bench: 'adjustable', decline_bench: 'sit up',
  barbell: 'olympic rod', ez_bar: 'curl zigzag', dumbbells: 'free weights db', hip_thrust_machine: 'glute', hip_adductor: 'abductor adduction abduction', back_extension: 'hyperextension roman chair', calf_machine: 'calves',
}
/** Words that say nothing about which machine it is. */
const VAGUE = new Set(['machine', 'the', 'a', 'my', 'and', 'for', 'station', 'gym', 'equipment', 'with', 'of'])
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w && !VAGUE.has(w))
const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)))

/** The most likely types for a typed name, best first. */
export function suggestTypes(text: string, max = 4): EquipmentType[] {
  const typed = words(text)
  if (!typed.length) return []
  const score = (type: EquipmentType) => {
    const label = words(EQUIPMENT_TYPES[type]), also = words(ALSO[type] ?? '')
    return typed.reduce((n, w) => n + (label.some((x) => same(x, w)) ? 2 : also.some((x) => same(x, w)) ? 1.5 : 0), 0) - label.length / 100
  }
  return TYPES.map((type) => ({ type, score: score(type) })).filter((t) => t.score >= 1).sort((a, b) => b.score - a.score).slice(0, max).map((t) => t.type)
}
