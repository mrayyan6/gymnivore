import { useState } from 'react'
import { Sheet } from '@/ui/kit'
import { Choices } from './parts'
import { SOURCES, type SourceId, type SourceProps } from './sources'

type Props = Pick<SourceProps, 'foods' | 'onAdd' | 'firstPhoto'> & { first?: SourceId }
function Body({ first = SOURCES[0].id, ...props }: Props) {
  const [id, setId] = useState<SourceId>(first)
  const { Panel } = SOURCES.find((s) => s.id === id)!
  return <div className="space-y-4"><Choices label="How to add food" options={SOURCES} value={id} onChange={setId} /><Panel {...props} goTo={setId} /></div>
}
export const AddFood = ({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) => <Sheet title="Add food" open={open} onClose={onClose}><Body {...props} /></Sheet>
