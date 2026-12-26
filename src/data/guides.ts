export interface Guide { steps: string[]; mistakes: [string, string]; feel: string }

/** Original how to text, one entry per exercise in exercises.ts. */
export const GUIDES: Record<string, Guide> = {
  // Legs
  calf_raise: {
    steps: ['Put the balls of your feet on the edge of the platform with your heels hanging free.', 'Lower your heels slowly until you feel a stretch in your calves.', 'Push up as high as you can and hold for one second.', 'Take about two seconds to come back down.'],
    mistakes: ['Bouncing at the bottom instead of pausing in the stretch.', 'Using so much weight that your heels barely move.'],
    feel: 'The back of your lower legs.',
  },
  leg_press: {
    steps: ['Sit with your back and hips flat on the pad and your feet shoulder width apart on the plate.', 'Release the safety handles and bend your knees towards your chest under control.', 'Stop before your lower back starts to lift off the pad.', 'Push through your whole foot until your legs are almost straight.', 'Put the safety handles back before you relax.'],
    mistakes: ['Locking your knees hard at the top.', 'Going so deep that your hips curl up off the seat.'],
    feel: 'The front of your thighs and your glutes.',
  },
  leg_extension: {
    steps: ['Set the back pad so your knees line up with the pivot of the machine.', 'Rest the lower pad just above your ankles and hold the handles.', 'Straighten your legs smoothly and pause for one second at the top.', 'Lower over about two seconds without letting the stack touch down.'],
    mistakes: ['Kicking the weight up with a swing.', 'Lifting your hips off the seat to finish a rep.'],
    feel: 'The front of your thighs, just above the knees.',
  },
  leg_curl: {
    steps: ['Line up your knees with the pivot of the machine and rest the pad just above your heels.', 'Press your hips into the pad and hold the handles.', 'Bend your knees and pull the pad towards you as far as it goes comfortably.', 'Return slowly over two to three seconds until your legs are nearly straight.'],
    mistakes: ['Lifting your hips to help the weight move.', 'Letting the weight drop on the way back.'],
    feel: 'The back of your thighs.',
  },
  smith_squat: {
    steps: ['Set the safety stops just below your lowest position, then rest the bar across your upper back, not on your neck.', 'Place your feet shoulder width apart and slightly in front of the bar.', 'Brace your stomach, turn the bar to unlock it, and sit down between your hips.', 'Go as low as you can with your heels down and your back in its natural shape.', 'Push the floor away to stand up, and hook the bar back after the last rep.'],
    mistakes: ['Letting your knees fall inwards on the way up.', 'Lifting your heels because your feet are too far back.'],
    feel: 'The front of your thighs and your glutes.',
  },
  back_squat: {
    steps: ['Set the safety bars just below your lowest position and the bar at upper chest height.', 'Rest the bar across your upper back, step back, and stand with your feet shoulder width apart.', 'Take a breath, brace your stomach, and bend your hips and knees together.', 'Go as low as you can with your heels down and your back in its natural shape.', 'Drive up through your whole foot, keeping your knees in line with your toes.'],
    mistakes: ['Letting your hips shoot up first so your back does the work.', 'Squatting without the safety bars set.'],
    feel: 'The front of your thighs and your glutes.',
  },
  hack_squat: {
    steps: ['Press your back and hips flat into the pad with your shoulders under the shoulder pads.', 'Place your feet shoulder width apart in the middle of the plate.', 'Release the safety handles and lower slowly until your thighs are about level with the plate or a little deeper.', 'Push through your whole foot until your legs are almost straight.', 'Lock the safety handles before you step out.'],
    mistakes: ['Letting your lower back come off the pad at the bottom.', 'Pushing only through your toes.'],
    feel: 'The front of your thighs.',
  },
  romanian_deadlift: {
    steps: ['Stand tall and hold the weight in front of your thighs, knees slightly bent.', 'Push your hips straight back and let the weight slide down close to your legs.', 'Stop when you feel a strong stretch behind your thighs, usually around mid shin.', 'Push your hips forward to stand tall again.'],
    mistakes: ['Rounding your back to reach lower.', 'Turning it into a squat by bending your knees more as you go down.'],
    feel: 'The back of your thighs and your glutes.',
  },
  hip_thrust: {
    steps: ['Rest your upper back on the pad or bench and set the padded bar or belt across the crease of your hips.', 'Place your feet flat so your shins are upright at the top.', 'Tuck your chin slightly and lift your hips until your body is level from shoulders to knees.', 'Squeeze your glutes for one second, then lower under control.'],
    mistakes: ['Arching your lower back to get higher.', 'Pushing through your toes instead of your whole foot.'],
    feel: 'Your glutes.',
  },
  hip_adduction: {
    steps: ['Sit upright with your back on the pad and your inner thighs against the leg pads.', 'Set a starting width that gives a mild stretch and no pain.', 'Squeeze your legs together smoothly and pause for one second.', 'Open again slowly until you feel the mild stretch.'],
    mistakes: ['Starting so wide that your groin hurts.', 'Letting the weight pull your legs open quickly.'],
    feel: 'The inside of your thighs.',
  },
  // Chest
  incline_press: {
    steps: ['Set the bench to about 30 degrees so the guided bar comes down to your upper chest.', 'Set the safety stops just above chest height, so the bar cannot rest on you.', 'Pull your shoulder blades back and down, grip a little wider than your shoulders, and turn the bar to unlock it.', 'Lower with control until the bar is close to your upper chest, elbows angled slightly down.', 'Press up until your arms are almost straight, and hook the bar back after the last rep.'],
    mistakes: ['Setting the bench too steep, which makes it a shoulder press.', 'Flaring your elbows straight out to the sides.'],
    feel: 'Your upper chest, with some help from your triceps and front shoulders.',
  },
  bench_press: {
    steps: ['Lie with your eyes under the bar and your feet flat on the floor. Use safety stops or a spotter for heavy sets.', 'Pull your shoulder blades back and down, and grip a little wider than your shoulders.', 'Lower the bar to the middle of your chest with your elbows about halfway between your sides and straight out.', 'Press up until your arms are straight, keeping your shoulder blades on the bench.'],
    mistakes: ['Bouncing the bar off your chest.', 'Lifting alone near your limit with no safety stops, or with clips you cannot take off.'],
    feel: 'Your chest, with help from your triceps and front shoulders.',
  },
  incline_db_press: {
    steps: ['Set the bench to about 30 degrees and rest a dumbbell on each thigh.', 'Lean back, using your legs to help bring the dumbbells to chest height.', 'Pull your shoulder blades back, then press up and slightly inwards without banging the dumbbells together.', 'Lower slowly until your hands are level with your upper chest.'],
    mistakes: ['Letting your wrists bend back under the weight.', 'Cutting the lower half of the movement short.'],
    feel: 'Your upper chest, with help from your triceps and front shoulders.',
  },
  chest_fly: {
    steps: ['Set the seat so the handles are level with the middle of your chest.', 'Sit with your back flat on the pad and keep a small bend in your elbows.', 'Bring the handles together in a wide arc, as if hugging a tree.', 'Squeeze for one second, then open slowly until you feel a mild stretch.'],
    mistakes: ['Letting the handles pull your arms far behind your body.', 'Bending and straightening your elbows, which turns it into a press.'],
    feel: 'The middle and inner part of your chest.',
  },
  cable_fly: {
    steps: ['Set both pulleys of the cable station to about shoulder height and take one handle in each hand.', 'Step forward with one foot in front and a small bend in your elbows.', 'Bring your hands together in front of your chest in a wide arc.', 'Squeeze for one second, then let your hands travel back slowly until you feel a mild stretch.'],
    mistakes: ['Leaning in and pushing with your body weight.', 'Letting the cables pull your shoulders back at the end.'],
    feel: 'Your chest, mostly when your hands meet.',
  },
  chest_press_machine: {
    steps: ['Set the seat so the handles line up with the middle of your chest.', 'Keep your back and head on the pad and your feet flat on the floor.', 'Press forward until your arms are almost straight.', 'Return slowly until your hands are close to your chest, without letting the stack touch down.'],
    mistakes: ['Rolling your shoulders forward at the end of the press.', 'Setting the seat too low, so the handles are up at your neck.'],
    feel: 'Your chest, with help from your triceps and front shoulders.',
  },
  push_up: {
    steps: ['Place your hands a little wider than your shoulders and make a straight line from head to heels.', 'Squeeze your glutes and brace your stomach.', 'Lower until your chest is just above the floor, elbows angled back.', 'Push the floor away until your arms are straight. Put your hands on a bench if you need it easier.'],
    mistakes: ['Letting your hips sag.', 'Reaching for the floor with your chin instead of your chest.'],
    feel: 'Your chest and triceps, with your stomach working to hold you straight.',
  },
  // Back
  lat_pulldown: {
    steps: ['Set the thigh pad so you stay seated, and grip the bar a little wider than your shoulders.', 'Lean back very slightly and lift your chest.', 'Pull your elbows down towards your sides until the bar reaches your upper chest.', 'Let the bar rise slowly until your arms are straight and you feel a stretch.'],
    mistakes: ['Swinging your body back to move the weight.', 'Pulling the bar down behind your neck.'],
    feel: 'The sides of your back, below your armpits.',
  },
  cable_row: {
    steps: ['Sit with your knees slightly bent and your back upright.', 'Start with your arms straight and your shoulders reaching forward a little.', 'Pull the handle to your stomach, keeping your elbows close and your shoulder blades moving together.', 'Pause for one second, then reach forward again slowly.'],
    mistakes: ['Rocking backwards and forwards to create momentum.', 'Shrugging your shoulders up towards your ears.'],
    feel: 'The middle of your back, between and below your shoulder blades.',
  },
  pendlay_row: {
    steps: ['Stand with the bar over the middle of your feet and grip it a little wider than your shoulders.', 'Bend at the hips until your back is flat and close to level with the floor.', 'Brace your stomach and pull the bar quickly to the bottom of your chest.', 'Lower it to the floor under control and let it stop fully before the next rep.'],
    mistakes: ['Standing up a little more with each rep.', 'Rounding your lower back to reach the bar. Raise the bar on blocks or plates instead.'],
    feel: 'The middle of your back, with help from your biceps.',
  },
  chest_supported_row: {
    steps: ['Set the seat or bench so the pad supports your chest and your arms can hang straight.', 'Keep your chest on the pad and take the handles or dumbbells.', 'Pull your elbows back until your hands are beside your ribs, and squeeze your shoulder blades together.', 'Lower slowly until your arms are straight.'],
    mistakes: ['Lifting your chest off the pad to finish the rep.', 'Shrugging instead of pulling your elbows back.'],
    feel: 'The middle of your back and the back of your shoulders.',
  },
  straight_arm_pulldown: {
    steps: ['Set the pulley high and take a bar or rope with your arms almost straight.', 'Step back, lean forward slightly from the hips and brace your stomach.', 'Sweep your hands down in an arc until they reach your thighs.', 'Let your hands rise slowly until you feel a stretch under your arms.'],
    mistakes: ['Bending your elbows so it becomes a triceps pushdown.', 'Rocking your body to start each rep.'],
    feel: 'The sides of your back, all the way down from your armpits.',
  },
  pull_up: {
    steps: ['Hang from the bar with your hands a little wider than your shoulders.', 'Brace your stomach and pull your shoulders down away from your ears.', 'Drive your elbows down until your chin is over the bar.', 'Lower slowly until your arms are straight. Use a band or an assisted machine if you cannot do clean reps yet.'],
    mistakes: ['Kicking your legs to get up.', 'Doing half reps without straightening your arms.'],
    feel: 'The sides of your back, with help from your biceps.',
  },
  back_extension: {
    steps: ['Set the pad just below your hip bones so you can bend freely at the hips.', 'Cross your arms on your chest and keep your back in its natural shape.', 'Lower your upper body until you feel a stretch behind your thighs.', 'Lift until your body is in a straight line, then stop.'],
    mistakes: ['Leaning far back past a straight line at the top.', 'Swinging up quickly.'],
    feel: 'Your lower back, glutes and the back of your thighs.',
  },
  // Shoulders
  shoulder_press: {
    steps: ['Set the seat so the handles start at about ear to shoulder height.', 'Keep your back on the pad and your feet flat on the floor.', 'Press up until your arms are almost straight.', 'Lower slowly until your hands are back near shoulder height.'],
    mistakes: ['Arching your lower back off the pad.', 'Lowering only halfway.'],
    feel: 'The front and side of your shoulders, with help from your triceps.',
  },
  db_shoulder_press: {
    steps: ['Sit on an upright bench and bring the dumbbells to shoulder height.', 'Keep your elbows slightly in front of your body and your stomach braced.', 'Press up until your arms are almost straight and the dumbbells are over your head.', 'Lower slowly to shoulder height.'],
    mistakes: ['Leaning back so your upper chest does the work.', 'Letting the dumbbells drift out to the sides.'],
    feel: 'The front and side of your shoulders, with help from your triceps.',
  },
  lateral_raise: {
    steps: ['Stand tall with a dumbbell in each hand and a small bend in your elbows.', 'Raise your arms out to the sides and slightly forward, leading with your elbows.', 'Stop at shoulder height.', 'Lower over two to three seconds.'],
    mistakes: ['Swinging your body to lift a weight that is too heavy.', 'Shrugging your shoulders up towards your ears.'],
    feel: 'The outside of your shoulders.',
  },
  rear_delt_fly: {
    steps: ['Bend forward at the hips with a flat back and let the dumbbells hang below your chest.', 'Keep a small bend in your elbows.', 'Raise your arms out to the sides until they are level with your shoulders.', 'Lower slowly without swinging.'],
    mistakes: ['Pulling your elbows back like a row.', 'Standing up a little on every rep.'],
    feel: 'The back of your shoulders.',
  },
  face_pull: {
    steps: ['Set a pulley of the cable station to about face height and attach the rope.', 'Hold the ends of the rope and step back until your arms are straight.', 'Pull the rope towards your face, moving your hands apart and your elbows out.', 'Pause for one second, then straighten your arms slowly.'],
    mistakes: ['Using so much weight that you lean back to move it.', 'Letting your elbows drop down to your sides.'],
    feel: 'The back of your shoulders and between your shoulder blades.',
  },
  // Biceps
  incline_db_curl: {
    steps: ['Set the bench to about 45 to 60 degrees and sit back with your arms hanging straight down.', 'Turn your palms forward and keep your upper arms still.', 'Curl the dumbbells up without moving your elbows forward.', 'Lower slowly until your arms are straight and you feel a stretch.'],
    mistakes: ['Lifting your shoulders off the bench.', 'Stopping before your arms are straight.'],
    feel: 'The front of your upper arms, with a stretch at the bottom.',
  },
  preacher_curl: {
    steps: ['Set the seat so your upper arms lie flat on the pad and your elbows line up with the pivot of the machine.', 'Take the two handles with your palms up.', 'Curl the handles towards your shoulders, keeping your upper arms on the pad.', 'Lower slowly until your arms are almost straight, without dropping into the stretch.'],
    mistakes: ['Lifting your elbows off the pad.', 'Letting the weight fall and pull your arms straight.'],
    feel: 'The front of your upper arms, close to the elbow.',
  },
  hammer_curl: {
    steps: ['Stand with a dumbbell in each hand and your palms facing each other.', 'Keep your elbows close to your sides.', 'Curl the dumbbells up without turning your wrists.', 'Lower slowly until your arms are straight.'],
    mistakes: ['Swinging your hips to start the rep.', 'Letting your elbows travel forward.'],
    feel: 'The outside of your upper arms and the top of your forearms.',
  },
  barbell_curl: {
    steps: ['Stand tall and hold the bar at shoulder width with your palms forward.', 'Brace your stomach and keep your elbows at your sides.', 'Curl the bar to the front of your shoulders.', 'Lower it over about two seconds until your arms are straight.'],
    mistakes: ['Leaning back to get the bar up.', 'Bending your wrists back. An EZ bar can be more comfortable.'],
    feel: 'The front of your upper arms.',
  },
  cable_curl: {
    steps: ['Set a pulley of the cable station to the bottom and attach a straight bar or handle.', 'Stand one small step back with your elbows at your sides and palms up.', 'Curl your hands to shoulder height without moving your elbows.', 'Lower slowly and keep some tension on the cable at the bottom.'],
    mistakes: ['Leaning back as the set gets hard.', 'Letting the stack rest between reps.'],
    feel: 'The front of your upper arms through the whole movement.',
  },
  // Triceps
  overhead_extension: {
    steps: ['Attach the rope to the cable, take both ends, and turn to face away from the pulley.', 'Take a small step forward, brace your stomach, and bring your elbows up beside your head.', 'Straighten your arms forward and up until they are fully extended.', 'Bend your elbows slowly until you feel a stretch behind your upper arms.'],
    mistakes: ['Arching your lower back to help the weight.', 'Letting your elbows spread wide apart.'],
    feel: 'The back of your upper arms, with a stretch at the bottom.',
  },
  pushdown: {
    steps: ['Set the pulley high, attach the rope, and stand close with your elbows at your sides.', 'Push the rope down until your arms are straight.', 'Move the ends of the rope slightly apart at the bottom and pause.', 'Let your hands rise slowly to about chest height, keeping your elbows still.'],
    mistakes: ['Leaning over the rope and pressing with your body weight.', 'Letting your elbows move forward and back.'],
    feel: 'The back of your upper arms.',
  },
  vbar_pushdown: {
    steps: ['Set the pulley high and attach the V shaped bar.', 'Stand close with your elbows at your sides and your wrists straight.', 'Push the bar down until your arms are straight and pause.', 'Let it rise slowly until your forearms are a little above level.'],
    mistakes: ['Flaring your elbows out to push more weight.', 'Bending your wrists at the bottom.'],
    feel: 'The back of your upper arms.',
  },
  reverse_pushdown: {
    steps: ['Set the pulley high, attach a straight bar, and hold it with your palms facing up.', 'Use less weight than a normal pushdown and tuck your elbows to your sides.', 'Pull the bar down until your arms are straight, keeping your wrists firm.', 'Let it rise slowly to about chest height.'],
    mistakes: ['Using a weight that bends your wrists back.', 'Turning it into a row by pulling your elbows behind you.'],
    feel: 'The back of your upper arms, with your grip working too.',
  },
  dip_machine: {
    steps: ['Sit with your back on the pad and take the handles beside you. Use the belt or thigh pad if there is one.', 'Keep your chest up, your shoulders down and your elbows pointing back.', 'Press the handles down until your arms are almost straight.', 'Let them rise slowly until your elbows are bent to about a right angle.'],
    mistakes: ['Letting your shoulders rise up to your ears.', 'Going so high at the top that the front of your shoulders feels strained.'],
    feel: 'The back of your upper arms, with help from your lower chest.',
  },
  // Forearms
  wrist_curl: {
    steps: ['Sit and rest your forearms on your thighs or a bench with your palms up and your hands over the edge.', 'Let the dumbbells lower your hands gently.', 'Curl your wrists up as far as they go and pause.', 'Lower slowly.'],
    mistakes: ['Lifting your forearms off the support.', 'Using too much weight and moving only a little.'],
    feel: 'The inside of your forearms.',
  },
  reverse_wrist_curl: {
    steps: ['Sit and rest your forearms on your thighs or a bench with your palms down and your hands over the edge.', 'Start light, because this muscle is smaller.', 'Raise the back of your hands towards you and pause.', 'Lower slowly.'],
    mistakes: ['Gripping so hard that your wrist cannot move.', 'Swinging your arms to lift the weight.'],
    feel: 'The top of your forearms.',
  },
  // Abs
  knee_raise: {
    steps: ['Hang from the bar, or rest your forearms on the pads of the station with your back supported.', 'Pull your shoulders down and keep your body still.', 'Lift your knees towards your chest and curl your hips up at the top.', 'Lower your legs slowly until they are straight down.'],
    mistakes: ['Swinging to get your knees up.', 'Lifting only your thighs without curling your hips.'],
    feel: 'The front of your stomach, mostly the lower part.',
  },
  leg_raise: {
    steps: ['Hang from the bar, or rest your forearms on the pads of the station.', 'Keep your legs together and as straight as you comfortably can.', 'Raise your legs to about hip height or higher, curling your hips up at the end.', 'Lower slowly and stop any swing before the next rep. Bend your knees if you cannot stay still.'],
    mistakes: ['Dropping your legs and swinging into the next rep.', 'Arching your lower back at the bottom.'],
    feel: 'The front of your stomach. Your hip muscles will help.',
  },
  decline_situp: {
    steps: ['Hook your feet under the pads, or lie flat on a bench or the floor with your knees bent.', 'Cross your arms on your chest or hold a small plate there.', 'Curl your ribs towards your hips and come up as far as you can with control.', 'Lower slowly, one part of your back at a time.'],
    mistakes: ['Pulling on your neck with your hands.', 'Dropping back quickly and bouncing up.'],
    feel: 'The front of your stomach.',
  },
  plank: {
    steps: ['Rest on your forearms with your elbows under your shoulders and your feet together.', 'Make a straight line from your head to your heels.', 'Squeeze your glutes, brace your stomach, and pull your elbows gently towards your toes.', 'Keep breathing, and stop the set when your hips start to drop.'],
    mistakes: ['Letting your hips sag towards the floor.', 'Holding your breath.'],
    feel: 'Your whole stomach, not your lower back.',
  },
  dead_bug: {
    steps: ['Lie on your back with your arms pointing up and your knees bent above your hips.', 'Press your lower back gently into the floor.', 'Slowly lower one arm behind your head and the opposite leg towards the floor.', 'Stop before your back lifts, return, and change sides.'],
    mistakes: ['Letting your lower back arch off the floor.', 'Rushing the movement.'],
    feel: 'Deep in the front of your stomach.',
  },
  russian_twist: {
    steps: ['Sit with your knees bent and lean back until your stomach has to work.', 'Keep your back long and your heels lightly on the floor.', 'Turn your chest and shoulders to one side, then to the other. A turn to each side is one rep per side.', 'Move slowly and keep breathing. Hold a small weight only when this is easy.'],
    mistakes: ['Moving only your arms while your chest stays still.', 'Rounding your lower back.'],
    feel: 'The sides and front of your stomach.',
  },
  cable_crunch: {
    steps: ['Set the pulley high, attach the rope, and kneel facing the machine.', 'Hold the rope beside your head and keep your hips still.', 'Curl your ribs down towards your hips by rounding your upper back.', 'Pause, then rise slowly until you feel a stretch in your stomach.'],
    mistakes: ['Sitting back on your heels to move the weight.', 'Pulling the rope down with your arms.'],
    feel: 'The front of your stomach.',
  },
}
