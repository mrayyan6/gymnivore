import { z } from 'zod'
import { EQUIPMENT_TYPES, EXERCISES, type EquipmentType } from '../data/exercises.js'
import { CHOICES } from '../screens/guide/figure/choices.js'

/** What the app sends to /api/ai and what it gets back. Used by both sides, so they cannot drift apart. */
const text = (max: number) => z.string().trim().min(1).max(max)
const photo = z.string().max(1_400_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)
const muscle = z.enum(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'legs'])
const exerciseId = z.enum(EXERCISES.map((e) => e.id) as [string, ...string[]])
const equipmentType = z.enum([...(Object.keys(EQUIPMENT_TYPES) as EquipmentType[]), 'unknown'])
const amount = z.number().min(0).max(10_000)

const planChange = z.object({ op: z.enum(['add', 'remove', 'swap', 'edit']), weekday: z.number().int().min(1).max(7), exercise_id: exerciseId, new_exercise_id: exerciseId.nullable(), sets: z.number().int().min(1).max(10).nullable(), rep_min: z.number().int().min(1).max(600).nullable(), rep_max: z.number().int().min(1).max(600).nullable(), why: z.string().max(200) })
const planRow = z.object({ weekday: z.number(), exercise_id: exerciseId, sets: z.number(), rep_min: z.number(), rep_max: z.number() })

export const INPUT = {
  food: z.object({ photo: photo.nullable(), text: z.string().max(500), oil: z.enum(['light', 'normal', 'heavy']).nullable() }).refine((v) => v.photo || v.text.trim(), 'Add a photo or some text'),
  machine: z.object({ photo, hint: z.string().max(200) }),
  /** A screenshot of a health app or a watch */
  activity: z.object({ photo }),
  /** A new exercise, from its name and a few words */
  exercise: z.object({ name: text(60), about: z.string().max(300) }),
  parse: z.object({ text: text(400), exercises: z.array(z.object({ id: exerciseId, sets: z.number(), reps: z.number(), weight: z.number().nullable() })).min(1).max(20) }),
  goal: z.object({ text: text(500) }),
  plan: z.object({
    text: text(600),
    plan: z.array(planRow).max(80),
    allowed: z.array(exerciseId).max(80), training_days: z.array(z.number()).max(7), priority: z.array(muscle).max(8), facts: z.string().max(1500),
  }),
  coach: z.object({
    text: text(600), history: z.array(z.object({ who: z.enum(['me', 'coach']), text: z.string().max(1200) })).max(6),
    plan: z.array(planRow).max(80), allowed: z.array(exerciseId).max(80), training_days: z.array(z.number()).max(7), priority: z.array(muscle).max(8), facts: z.string().max(3500),
  }),
  meals: z.object({ kcal_left: z.number(), protein_left: z.number(), foods: z.array(z.object({ name: z.string().max(100), portion: z.string().max(60), kcal: z.number(), protein_g: z.number() })).max(60), wish: z.string().max(200),
    /** May be missing, and then it is gain */
    goal: z.enum(['gain', 'maintain', 'lose']).optional() }),
}

export const OUTPUT = {
  food: z.object({
    items: z.array(z.object({ name: z.string().max(100), portion: z.string().max(60), grams: amount, kcal_low: amount, kcal: amount, kcal_high: amount, protein_g: z.number().min(0).max(1000), carbs_g: z.number().min(0).max(1000), fat_g: z.number().min(0).max(1000), assumption: z.string().max(200) })).max(12),
    question: z.string().max(200).nullable(), problem: z.enum(['none', 'blurry', 'not_food']),
  }),
  machine: z.object({ candidates: z.array(z.object({ type: equipmentType, evidence: z.string().max(200) })).max(3), label_text: z.string().max(120).nullable(), problem: z.enum(['none', 'blurry', 'several_machines', 'not_equipment']) }),
  activity: z.object({
    activities: z.array(z.object({ kind: z.enum(['football', 'run', 'walk', 'cycle', 'swim', 'other', 'steps', 'gym']), minutes: amount.nullable(), km: amount.nullable(), steps: z.number().int().min(0).max(200_000).nullable(), kcal: amount.nullable() })).max(6),
    problem: z.enum(['none', 'blurry', 'not_activity']),
  }),
  exercise: z.object({
    /** What moves, in words. Written first, so the choices below follow from it. */
    motion: z.string().max(300), known: z.boolean(), name: z.string().min(1).max(60), muscle, helps: z.array(muscle).max(3), needs: z.array(z.enum(Object.keys(EQUIPMENT_TYPES) as [EquipmentType, ...EquipmentType[]])).max(4),
    kind: z.enum(['weight', 'bodyweight', 'time']), per_hand: z.boolean(), per_side: z.boolean(),
    steps: z.array(z.string().max(200)).min(3).max(5), mistakes: z.array(z.string().max(200)).min(2).max(2), feel: z.string().max(200),
    base: z.enum(CHOICES.base), arms: z.enum(CHOICES.arms), legs: z.enum(CHOICES.legs), trunk: z.enum(CHOICES.trunk), gear: z.enum(CHOICES.gear), view: z.enum(CHOICES.view), one_side: z.boolean(), go: z.string().max(24), back: z.string().max(24),
    /** False when none of the movements looks like the real one */
    drawing_fits: z.boolean(),
  }),
  parse: z.object({
    entries: z.array(z.object({ exercise_id: exerciseId, skipped: z.boolean(), sets: z.array(z.object({ weight: z.number().min(0).max(500).nullable(), reps: z.number().int().min(0).max(600) })).max(10) })).max(20),
    unclear: z.string().max(200).nullable(),
  }),
  goal: z.object({ muscles: z.array(muscle).max(2), prefer: z.array(exerciseId).max(4), avoid: z.array(exerciseId).max(10), reply: z.string().max(600) }),
  plan: z.object({
    reply: z.string().max(900),
    changes: z.array(planChange).max(12),
  }),
  /** One answer for everything: a question, a goal for one month, or a change for every week */
  coach: z.object({ kind: z.enum(['answer', 'goal', 'plan']), reply: z.string().max(1200), muscles: z.array(muscle).max(2), prefer: z.array(exerciseId).max(4), avoid: z.array(exerciseId).max(10), changes: z.array(planChange).max(12) }),
  meals: z.object({ ideas: z.array(z.object({ title: z.string().max(80), items: z.array(z.object({ name: z.string().max(100), amount: z.string().max(60), kcal: amount, protein_g: z.number().min(0).max(1000), carbs_g: z.number().min(0).max(1000), fat_g: z.number().min(0).max(1000) })).max(6), note: z.string().max(200) })).max(4) }),
}
export type Task = keyof typeof INPUT
export type AiInput<T extends Task> = z.input<(typeof INPUT)[T]>
export type AiOutput<T extends Task> = z.output<(typeof OUTPUT)[T]>
export type AiReply<T extends Task> = { ok: true; data: AiOutput<T>; provider: 'gemini' | 'groq' } | { ok: false; error: string }
