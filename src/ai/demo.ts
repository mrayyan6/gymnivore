import type { AiOutput, AiReply, Task } from './contract'

/** Sample answers for the demo. Not part of a normal build. */
const SAMPLES: { [T in Task]: AiOutput<T> } = {
  food: { items: [
    { name: 'Chicken biryani', portion: '1 full plate', grams: 350, kcal_low: 480, kcal: 580, kcal_high: 740, protein_g: 26, carbs_g: 72, fat_g: 20, assumption: 'this is a sample. The demo does not look at your photo or text' },
    { name: 'Raita', portion: '1 small bowl', grams: 100, kcal_low: 50, kcal: 65, kcal_high: 90, protein_g: 3, carbs_g: 6, fat_g: 3, assumption: 'Full fat yoghurt' },
  ], question: 'How many pieces of chicken?', problem: 'none' },
  machine: { candidates: [{ type: 'chest_fly_machine', evidence: 'Two upright arms with pads and a weight stack' }, { type: 'chest_press_machine', evidence: 'Seat with a back pad' }], label_text: 'PEC DECK', problem: 'none' },
  parse: { entries: [{ exercise_id: 'lat_pulldown', skipped: false, sets: [{ weight: 40, reps: 8 }, { weight: 40, reps: 8 }, { weight: 35, reps: 10 }] }], unclear: null },
  goal: { muscles: ['abs'], prefer: ['cable_crunch'], avoid: [], reply: 'You want more ab work this month. Ab training builds the muscle, but how visible it is depends mostly on body fat.' },
  plan: { reply: 'I swapped the curls on Monday for side delts. Your biceps still get curls on Thursday.', changes: [{ op: 'swap', weekday: 1, exercise_id: 'incline_db_curl', new_exercise_id: 'lateral_raise', sets: 3, rep_min: 12, rep_max: 15, why: 'Side delts only get 3 sets now' }] },
  coach: { kind: 'goal', reply: 'This month only: more ab work on Tuesday and Friday. Ab training builds the muscle, but how much you see depends mostly on body fat. Look at it below and approve it if you like it.', muscles: ['abs'], prefer: ['cable_crunch'], avoid: [], changes: [] },
  activity: { activities: [{ kind: 'run', minutes: 30, km: 5, steps: null, kcal: 300 }], problem: 'none' },
  exercise: { motion: 'The front knee bends and the hips go down.', known: true, name: 'Bulgarian split squat', muscle: 'legs', helps: [], needs: ['dumbbells'], kind: 'weight', per_hand: true, per_side: true, steps: ['Put your back foot on a bench.', 'Lower until your front thigh is level.', 'Push up through your front foot.'], mistakes: ['Leaning far forwards.', 'Pushing with the back foot.'], feel: 'The front of your thigh and your glutes.', base: 'split', arms: 'hang', legs: 'lunge', trunk: 'still', gear: 'dumbbells', view: 'side', one_side: true, go: 'Lower slowly', back: 'Push up', drawing_fits: true },
  meals: { ideas: [{ title: 'Eggs and roti', items: [{ name: 'Boiled eggs', amount: '3', kcal: 230, protein_g: 19, carbs_g: 2, fat_g: 16 }, { name: 'Roti', amount: '2', kcal: 240, protein_g: 8, carbs_g: 48, fat_g: 1 }], note: 'Quick, with plenty of protein.' }] },
}
export async function demoAnswer<T extends Task>(task: T): Promise<AiReply<T>> {
  await new Promise((r) => setTimeout(r, 900))
  return { ok: true, data: SAMPLES[task], provider: 'gemini' }
}
