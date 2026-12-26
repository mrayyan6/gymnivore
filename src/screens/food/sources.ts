import type { ComponentType } from 'react'
import type { Food } from '@/data/types'
import type { Draft } from './logic'
import { BarcodePanel } from './BarcodePanel'
import { EstimatePanel } from './EstimatePanel'
import { ManualPanel } from './ManualPanel'
import { SearchPanel } from './SearchPanel'

export type SourceId = 'estimate' | 'barcode' | 'search' | 'manual'
export interface SourceProps {
  foods: Food[]
  /** Saves the entries and closes the sheet. Rejects when saving fails. With ids, trying again never adds them twice. */
  onAdd: (drafts: Draft[], ids?: string[]) => Promise<void>
  goTo: (id: SourceId) => void
  /** A photo taken or uploaded with the buttons on the Food screen */
  firstPhoto?: File
}
/** To add a new way of adding food: add its id above and one line here. */
export const SOURCES: { id: SourceId; label: string; Panel: ComponentType<SourceProps> }[] = [
  { id: 'estimate', label: 'Photo or describe', Panel: EstimatePanel },
  { id: 'barcode', label: 'Barcode', Panel: BarcodePanel },
  { id: 'search', label: 'Search', Panel: SearchPanel },
  { id: 'manual', label: 'Type it in', Panel: ManualPanel },
]
