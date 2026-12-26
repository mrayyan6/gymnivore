import { useMemo, useState } from 'react'
import { BUILT_IN_FOODS } from '@/data/foods'
import type { Food, UserSettings } from '@/data/types'
import { Button, Notice, Sheet } from '@/ui/kit'
import { AiIdeas } from './AiIdeas'
import type { Item, MealIdea } from './estimate'
import { EstimateList } from './EstimateList'
import { LITTLE_KCAL, mealIdeas } from './ideas'
import { draftFrom, fromBuiltIn, fromDish, nameTaken, whole } from './logic'
import { Amounts, useSave } from './parts'
import type { SourceProps } from './sources'

interface Props { foods: Food[]; goal: UserSettings['goal_mode']; kcalLeft: number; proteinLeft: number | null; onAdd: SourceProps['onAdd'] }
function SavedIdeas({ foods, kcalLeft, proteinLeft, onAdd }: Props) {
  const ideas = useMemo(() => mealIdeas([...foods.map(fromDish), ...BUILT_IN_FOODS.filter((f) => !nameTaken(foods, f.name)).map(fromBuiltIn)], kcalLeft, proteinLeft), [foods, kcalLeft, proteinLeft])
  const { error, busy, run } = useSave()
  if (!ideas.length) return <p>No saved or built in food is small enough for the {whole(kcalLeft)} kcal left. A smaller portion of something you like is fine.</p>
  return (
    <div className="space-y-4">
      <p className="text-soft">Up to {whole(kcalLeft)} kcal{proteinLeft === null ? '' : proteinLeft > 0 ? `, aiming for ${whole(proteinLeft)} g protein` : '. You have reached your protein for today'}. One portion of each food.</p>
      <ul className="divide-y divide-line">
        {ideas.map((idea) => (
          <li key={idea.foods.map((f) => f.key).join()} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="font-medium">{idea.foods.map((f) => f.name).join(' + ')}</p><Amounts kcal={idea.kcal} protein={idea.protein} /></div>
            <Button disabled={busy} aria-label={`Add ${idea.foods.map((f) => f.name).join(' and ')}`} onClick={() => void run(() => onAdd(idea.foods.map((f) => draftFrom(f, 1))))}>Add</Button>
          </li>
        ))}
      </ul>
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  )
}

function Body(props: Props) {
  const [ideas, setIdeas] = useState<MealIdea[]>([])
  const [items, setItems] = useState<Item[] | null>(null)
  if (props.kcalLeft < LITTLE_KCAL) return <p>You have reached your calories for today, or are very close. If you are still hungry, have something you like. Going a little over is fine, and you should still eat your normal meals tomorrow.</p>
  if (items) return <EstimateList items={items} source="text" foods={props.foods} back="Back to ideas" onBack={() => setItems(null)} onChange={setItems} onAdd={props.onAdd} />
  return <div className="space-y-4"><SavedIdeas {...props} /><AiIdeas {...props} ideas={ideas} onIdeas={setIdeas} onOpen={setItems} /></div>
}
export const Ideas = ({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) => <Sheet title="What you can eat today" open={open} onClose={onClose}><Body {...props} /></Sheet>
