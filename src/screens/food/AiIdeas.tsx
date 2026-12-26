import { useState } from 'react'
import type { Food, UserSettings } from '@/data/types'
import { Button, Field, Notice } from '@/ui/kit'
import { ideaItems, listTotals, mealsInput, WISH_MAX, type Item, type MealIdea } from './estimate'
import { whole } from './logic'
import { AiBusy, Amounts, useAi } from './parts'

function IdeaRow({ idea, kcalLeft, onOpen }: { idea: MealIdea; kcalLeft: number; onOpen: (items: Item[]) => void }) {
  const items = ideaItems(idea)
  const sum = listTotals(items)
  const over = Math.round(sum.kcal) - kcalLeft
  return (
    <li className="space-y-2 py-3">
      <div>
        <p className="font-medium break-words">{idea.title}</p>
        <p className="text-sm break-words text-soft">{idea.items.map((i) => (i.amount ? `${i.name} (${i.amount})` : i.name)).join(', ')}</p>
        <Amounts kcal={sum.kcal} protein={sum.protein} />
        {over > 0 && <p className="text-sm text-warn">{whole(over)} kcal more than you have left.</p>}
        {idea.note && <p className="text-sm break-words">{idea.note}</p>}
      </div>
      <Button className="w-full" aria-label={`Check and add ${idea.title}`} onClick={() => onOpen(items)}>Check and add</Button>
    </li>
  )
}

/** Extra ideas on request. The list above works without this. */
export function AiIdeas({ foods, kcalLeft, proteinLeft, goal, ideas, onIdeas, onOpen }: { foods: Food[]; goal: UserSettings['goal_mode']; kcalLeft: number; proteinLeft: number | null; ideas: MealIdea[]; onIdeas: (ideas: MealIdea[]) => void; onOpen: (items: Item[]) => void }) {
  const [wish, setWish] = useState('')
  const [error, setError] = useState('')
  const { busy, ask, cancel } = useAi('meals')
  const send = async () => {
    setError('')
    const reply = await ask(mealsInput(foods, kcalLeft, proteinLeft, wish, goal))
    if (!reply) return
    if (!reply.ok) return setError(reply.error)
    const useful = reply.data.ideas.filter((i) => i.items.length > 0)
    if (useful.length) onIdeas(useful); else setError('The AI had no idea that fits. Try other words, or use Add food to type a meal in.')
  }
  return (
    <section className="space-y-3 border-t border-line pt-4">
      <h3 className="font-semibold">Other ideas</h3>
      {busy ? <AiBusy text="Looking for ideas." onCancel={cancel} /> : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void send() }}>
          <Field label="What do you feel like? (optional)" placeholder="Something quick" autoComplete="off" maxLength={WISH_MAX} value={wish} onChange={(e) => setWish(e.target.value)} />
          <Button type="submit" className="w-full">Suggest with AI</Button>
        </form>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {ideas.length > 0 && !busy && (
        <>
          <p className="text-sm text-soft">Suggestions from the AI. The calories are estimates.</p>
          <ul className="divide-y divide-line">{ideas.map((idea, n) => <IdeaRow key={n} idea={idea} kcalLeft={kcalLeft} onOpen={onOpen} />)}</ul>
        </>
      )}
    </section>
  )
}
