import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, Plus } from 'lucide-react'
import { monthOf, today } from '@/lib/dates'
import { useRows } from '@/lib/useData'
import { AddEquipment } from '@/screens/gym/AddEquipment'
import { bucket } from '@/screens/gym/bucket'
import { EditEquipment } from '@/screens/gym/EditEquipment'
import { exercisesOn, typeLabel } from '@/screens/gym/gym'
import { MachinePhoto } from '@/screens/gym/PhotoParts'
import { tidyPhotos } from '@/screens/gym/photos'
import { Thumb } from '@/screens/guide/figure/Figure'
import { Button, Page, plate, Sheet } from '@/ui/kit'

export default function Gym() {
  const equipment = useRows('equipment'), planItems = useRows('plan_items'), focuses = useRows('focuses')
  const [adding, setAdding] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  useEffect(() => { void tidyPhotos(bucket).catch(() => {}) }, [])
  if (!equipment || !planItems || !focuses) return <Page title="Gym">{null}</Page>

  const list = equipment.toSorted((a, b) => a.name.localeCompare(b.name))
  const goals = focuses.filter((f) => f.status === 'active' && f.month >= monthOf(today()))
  const plannedIds = [...planItems.map((p) => p.exercise_id), ...goals.flatMap((f) => f.changes.filter((c) => !c.cut).map((c) => c.exercise_id))]
  const editing = list.find((e) => e.id === editId)

  return (
    <Page title="Gym" glow="abs" sub="Your plan only offers exercises this equipment allows." action={list.length > 0 && <Button look="main" onClick={() => setAdding(true)}><Plus size={18} />Add</Button>}>
      <Link to="/settings" className="-mt-3 mb-2 inline-flex min-h-11 items-center gap-1 font-semibold text-accent"><ChevronLeft aria-hidden size={18} />Settings</Link>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((item) => {
            const uses = exercisesOn(item), type = typeLabel(item.type)
            return (
              <li key={item.id} style={plate(uses[0]?.muscle ?? 'legs')} className="tint flex items-center gap-3 rounded-3xl py-3 pr-1 pl-3">
                {item.photo_path ? <MachinePhoto item={item} small /> : uses[0] && <Thumb exercise={uses[0]} className="h-16 max-w-20 min-w-20" />}
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold wrap-anywhere">{item.name}</h2>
                  {type && type !== item.name && <p className="text-sm text-soft">{type}</p>}
                  <p className="text-sm">{uses.length ? uses.map((e) => e.name).join(', ') : 'No exercises use this yet.'}</p>
                  {item.note && <p className="text-sm text-soft wrap-anywhere">Note: {item.note}</p>}
                </div>
                <Button look="quiet" aria-label={`Edit ${item.name}`} onClick={() => setEditId(item.id)}>Edit</Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="space-y-4">
          <p className="text-soft">No equipment yet. Add what your gym has, so the app only suggests exercises you can do there.</p>
          <Button look="main" className="w-full" onClick={() => setAdding(true)}><Plus size={18} />Add equipment</Button>
        </div>
      )}
      <Sheet title="Add equipment" open={adding} onClose={() => setAdding(false)}><AddEquipment equipment={equipment} onClose={() => setAdding(false)} /></Sheet>
      <Sheet title={editing?.name ?? ''} open={editing != null} onClose={() => setEditId(null)}>
        {editing && <EditEquipment item={editing} equipment={equipment} plannedIds={plannedIds} onClose={() => setEditId(null)} />}
      </Sheet>
    </Page>
  )
}
