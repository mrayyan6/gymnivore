import { useEffect, useRef, useState } from 'react'
import { askAi } from '@/ai/client'
import type { Equipment } from '@/data/types'
import { Button, Field, Notice } from '@/ui/kit'
import { typeLabel } from './gym'
import { readMachine, type Guess, type Identified } from './identify'
import { PhotoInputs, PhotoNote, PhotoPreview, useNoteSeen } from './PhotoParts'
import { usePhoto } from './usePhoto'

interface Props {
  equipment: Equipment[]
  onChoose: (guess: Guess, label: string, photo: Blob) => void
  /** Nothing fits. The label text is passed on when the machine itself is unknown. */
  onNone: (label: string, photo: Blob) => void
  onBack: () => void
}
type State = { step: 'ready' } | { step: 'asking' } | { step: 'failed'; error: string } | { step: 'answered'; answer: Identified }

/** Photo, optional hint, then up to 3 suggestions. Nothing is saved here. */
export function IdentifyPhoto({ equipment, onChoose, onNone, onBack }: Props) {
  const seen = useNoteSeen()
  const { shot, error, busy, pick } = usePhoto()
  const [hint, setHint] = useState('')
  const [state, setState] = useState<State>({ step: 'ready' })
  /** Goes up on every change, so an answer about an older photo is ignored. */
  const question = useRef(0)
  useEffect(() => () => { question.current++ }, [])
  const go = (next: State) => { question.current++; setState(next) }
  const take = (file: File) => { go({ step: 'ready' }); void pick(file) }
  const ask = async () => {
    if (!shot) return
    go({ step: 'asking' })
    const mine = question.current
    const reply = await askAi('machine', { photo: shot.base64, hint: hint.trim() })
    if (mine === question.current) go(reply.ok ? { step: 'answered', answer: readMachine(reply.data) } : { step: 'failed', error: reply.error })
  }

  if (seen === undefined) return null
  if (!seen) return <div className="space-y-4"><PhotoNote /><Button className="w-full" onClick={onBack}>Add it by hand</Button></div>
  const asking = state.step === 'asking'
  return (
    <div className="space-y-4">
      {shot ? <PhotoPreview photo={shot.blob} alt="The photo you picked" /> : <p>Take a photo of one machine, from the side if you can. A photo of its instruction label also works.</p>}
      {busy && <Notice>Preparing the photo.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {state.step === 'answered' && shot
        ? <Answer answer={state.answer} equipment={equipment} onPick={take} onChoose={(g) => onChoose(g, state.answer.label, shot.blob)} onNone={() => onNone(state.answer.guesses.length ? '' : state.answer.label, shot.blob)} />
        : (
          <>
            {asking ? (
              <>
                <Notice>The AI is looking at the photo. This can take up to a minute.</Notice>
                <Button className="w-full" onClick={() => go({ step: 'ready' })}>Cancel</Button>
              </>
            ) : (
              <>
                {shot && <Field label="Hint (optional)" value={hint} maxLength={200} placeholder="You sit and pull a bar down" onChange={(e) => setHint(e.target.value)} />}
                {state.step === 'failed' && <Notice tone="bad">{state.error}</Notice>}
                {shot && <Button look="main" className="w-full" onClick={() => void ask()}>{state.step === 'failed' ? 'Try again' : 'Identify'}</Button>}
                <PhotoInputs disabled={busy} onPick={take} />
              </>
            )}
            <Button look="quiet" className="w-full" onClick={onBack}>Add it by hand</Button>
          </>
        )}
    </div>
  )
}

function Answer({ answer: { guesses, label, problem }, equipment, onPick, onChoose, onNone }: { answer: Identified; equipment: Equipment[]; onPick: (file: File) => void; onChoose: (guess: Guess) => void; onNone: () => void }) {
  return (
    <div className="space-y-4">
      {problem && <><Notice tone="warn">{problem}</Notice><PhotoInputs onPick={onPick} /></>}
      {label && <p>Text on the machine: <span className="font-medium wrap-anywhere">{label}</span></p>}
      {guesses.length > 0 && (
        <div>
          <h3 className="text-lg font-bold">Which one is it?</h3>
          <p className="text-soft">These are suggestions from the AI. Nothing is saved yet.</p>
          <ul className="mt-2 space-y-2">
            {guesses.map((g) => (
              <li key={g.type}>
                <button type="button" onClick={() => onChoose(g)} className="min-h-16 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-left active:bg-sunk">
                  <span className="block text-lg font-semibold">{typeLabel(g.type)}</span>
                  <span className="block text-soft wrap-anywhere">{g.evidence}</span>
                  {equipment.some((e) => e.type === g.type) && <span className="block text-sm">Your gym list already has this type.</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Button className="w-full" onClick={onNone}>{guesses.length ? 'None of these' : 'Add it by hand'}</Button>
      {!problem && <PhotoInputs onPick={onPick} />}
    </div>
  )
}
