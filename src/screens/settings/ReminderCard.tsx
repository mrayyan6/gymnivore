import { Card } from '@/ui/kit'

/** Opens a screen of the Android app. Chrome only does this for a link that was tapped. */
const appLink = (screen: 'reminders' | 'health') => `intent://${screen}#Intent;scheme=gymnivore;package=com.mrayyan6.gymnivore;end`
const isAndroid = () => /Android/i.test(navigator.userAgent)
const LINK = 'flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-4 font-semibold active:opacity-80'

export function HealthCard() {
  return (
    <Card>
      <h2 className="text-lg font-bold">Samsung Health</h2>
      <p className="mb-3 text-soft">Brings in your steps and workouts, so your calorie target goes up on days you move a lot. It reads only time, distance, steps and calories.</p>
      {isAndroid()
        ? <><a href={appLink('health')} className={LINK}>Connect Samsung Health</a><p className="mt-2 text-sm text-soft">Needs the Gymnivore app with the widget set up. Without a watch, add sport by hand on the Food screen.</p></>
        : <p>This works on Android phones with the Gymnivore app installed. On other devices, add sport by hand on the Food screen.</p>}
    </Card>
  )
}

export default function ReminderCard() {
  const android = isAndroid()
  return (
    <Card>
      <h2 className="text-lg font-bold">Workout reminders</h2>
      <p className="mb-3 text-soft">A notification in the morning with the plan, and one in the evening that asks if you have done it. Never on rest days, and not after you finished.</p>
      {android
        ? <><a href={appLink('reminders')} className={LINK}>Change the reminders</a><p className="mt-2 text-sm text-soft">Needs the Gymnivore app with the widget set up.</p></>
        : <p>Reminders work on Android phones with the Gymnivore app installed.</p>}
    </Card>
  )
}
