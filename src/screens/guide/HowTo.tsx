import { useState, type ReactNode } from 'react'
import { EQUIPMENT_TYPES, exercise, MUSCLES } from '@/data/exercises'
import { GUIDES } from '@/data/guides'
import { ownId } from '@/data/own'
import { remove } from '@/lib/db'
import { useRows, useSettings } from '@/lib/useData'
import { Button, MuscleTag, Sheet } from '@/ui/kit'
import { Figure } from './figure/Figure'
import { Video } from './Video'

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="mb-1 font-semibold">{title}</h3>{children}</section>

function Body({ exerciseId }: { exerciseId: string }) {
  const settings = useSettings()
  const item = exercise(exerciseId)
  const guide = Object.hasOwn(GUIDES, exerciseId) ? GUIDES[exerciseId] : undefined
  const worked = MUSCLES.filter((m) => item.works[m.id])
  return (
    <div className="space-y-5">
      <Figure exercise={item} />
      <Part title="Muscles worked">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">{worked.map((m) => <li key={m.id} className="flex items-center gap-1.5"><MuscleTag muscle={m.id} /><span className="text-sm text-soft">{item.works[m.id] === 1 ? 'main' : 'helps'}</span></li>)}</ul>
      </Part>
      <Part title="Video">{settings && <Video exercise={item} videos={settings.videos} />}</Part>
      {guide ? (
        <>
          <Part title="Steps"><ol className="list-decimal space-y-2 pl-6 marker:font-num marker:font-semibold">{guide.steps.map((s) => <li key={s}>{s}</li>)}</ol></Part>
          <Part title="Common mistakes"><ul className="list-disc space-y-2 pl-6">{guide.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></Part>
          <Part title="You should feel it in"><p>{guide.feel}</p></Part>
          <p className="text-sm text-soft">Stop if you feel sharp pain.</p>
        </>
      ) : <p>There are no written steps for this exercise yet. A video can help in the meantime.</p>}
      <Part title="Equipment"><p>{item.needs.length ? item.needs.map((n) => EQUIPMENT_TYPES[n]).join(' or ') : 'None'}</p></Part>
    </div>
  )
}

/** Hides an own exercise from every list. Plans and logged sets keep it. */
function Remove({ exerciseId, onDone }: { exerciseId: string; onDone: () => void }) {
  const [sure, setSure] = useState(false)
  const row = useRows('my_exercises')?.find((r) => ownId(r.id) === exerciseId)
  if (!row) return null
  return sure
    ? <div className="mt-6 space-y-2"><p>It leaves the lists you choose from. Your plan and the sets you logged keep it.</p><Button look="danger" className="w-full" onClick={() => void remove('my_exercises', row.id).then(onDone)}>Remove it</Button><Button className="w-full" onClick={() => setSure(false)}>Keep it</Button></div>
    : <Button className="mt-6 w-full" onClick={() => setSure(true)}>Remove this exercise</Button>
}

export default function HowTo({ exerciseId, open, onClose }: { exerciseId: string; open: boolean; onClose: () => void }) {
  return <Sheet title={exercise(exerciseId).name} open={open} onClose={onClose}><Body key={exerciseId} exerciseId={exerciseId} />{exerciseId.startsWith('my_') && <Remove exerciseId={exerciseId} onDone={onClose} />}</Sheet>
}
