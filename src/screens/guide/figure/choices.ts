/**
 * Drawings for exercises the user adds. The AI only picks from these lists, and every movement in them is made and checked by hand.
 * The words behind each name go into the prompt, see api/_lib/prompts.ts.
 */
export const BASES = {
  stand: 'standing upright', bent_over: 'standing, upper body bent far forwards', split: 'lunge stance, one foot in front', sit: 'sitting upright on a bench or machine', incline: 'lying back on an incline bench',
  lie_back: 'on the back on a flat bench', floor: 'on the back on the floor', lie_front: 'face down on a bench', kneel: 'kneeling upright', hang: 'hanging from a bar', push_up: 'hands and toes on the floor',
} as const
export const ARMS = {
  hang: 'still, hanging down, also when they hold weights', hips: 'still, hands on the hips or on a handle', at_chest: 'still, hands in front of the chest', on_back: 'still, holding a bar on the upper back', overhead: 'still, straight up', behind_head: 'still, hands beside the head',
  curl: 'elbow bends, hand comes up to the shoulder', press_up: 'press from the shoulders to over the head', press_front: 'press from the chest away from the body, also every bench press', fly: 'straight arms from the sides together in front of the chest',
  row: 'pull towards the ribs', upright_row: 'pull up along the body to the chest', pulldown: 'pull from above the head down to the chest', straight_pulldown: 'straight arms from high in front down to the thighs', face_pull: 'pull to the face with high elbows',
  raise_front: 'straight arms up to the front', raise_side: 'straight arms out to the sides', rear_fly: 'straight arms from the front out to the sides, for the rear shoulders',
  pushdown: 'elbows still at the sides, forearms push down', overhead_extension: 'elbows up beside the head, forearms straighten up', skull_crusher: 'lying, elbows up, forearms lower to the forehead', triceps_kickback: 'bent over, elbows at the sides, forearms straighten backwards',
  pullover: 'lying, straight arms from above the chest back over the head', pull_up: 'hands stay on the bar and the body goes up',
} as const
export const LEGS = {
  still: 'legs do not move', squat: 'both knees bend, hips go down, also step ups', lunge: 'down and up in a split stance', hinge: 'hips go back, upper body bends forwards, as in a deadlift', calf_raise: 'up on the toes', bridge: 'lying on the floor, hips lift',
  leg_raise: 'straight legs lift to the front', knee_raise: 'bent knees lift to the chest', leg_curl: 'heels to the bottom', leg_extension: 'sitting, knees straighten', kickback: 'one straight leg goes back', leg_out: 'one straight leg goes out to the side',
} as const
export const TRUNKS = { still: 'back does not move', crunch: 'ribs curl towards the hips', twist: 'chest turns to the side' } as const
export const GEARS = { none: 'nothing', dumbbells: 'one in each hand', one_dumbbell: 'one weight held with both hands or one hand, also a kettlebell', barbell: 'barbell, EZ bar or guided bar', cable_high: 'cable or band from above', cable_middle: 'cable, band or machine in front', cable_low: 'cable or band from the floor' } as const
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]
export const CHOICES = { base: keys(BASES), arms: keys(ARMS), legs: keys(LEGS), trunk: keys(TRUNKS), gear: keys(GEARS), view: ['side', 'front', 'back'] as ['side', 'front', 'back'] }
