import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { DEMO_SITE } from '@/lib/account'
import { db } from '@/lib/db'
import { Button, Field, Notice } from '@/ui/kit'
import { ANSWER_MAX, readAnswer, TEXT_MAX, withAnswer, type FoodAnswer } from './estimate'
import { EstimateList } from './EstimateList'
import { OILS, type Oil } from './logic'
import { AiBusy, Choices, useAi } from './parts'
import { PhotoPicker, usePhoto } from './PhotoPicker'
import type { SourceProps } from './sources'

const AGREED = 'photo-note'

function PhotoNote({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Before you send a photo</h3>
      <p>Food photos go to Google's free AI, or to Groq when Google is busy. People at Google may look at them, so do not send photos that show faces.</p>
      <p className="text-soft">Gymnivore does not keep the photo. You will not be asked again on this device.</p>
      <div className="flex gap-2"><Button onClick={onNo}>Go back</Button><Button look="main" className="flex-1" onClick={onYes}>I agree, send it</Button></div>
    </div>
  )
}

function Question({ question, answer, onType, onAsk }: { question: string; answer: string; onType: (answer: string) => void; onAsk: () => void }) {
  return (
    <form className="space-y-3 rounded-2xl border border-line bg-sunk p-3" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) onAsk() }}>
      <Field label={question} hint="Optional. A new estimate replaces the list below." autoComplete="off" maxLength={ANSWER_MAX} value={answer} onChange={(e) => onType(e.target.value)} />
      <Button type="submit" className="w-full" disabled={!answer.trim()}>Estimate again</Button>
    </form>
  )
}

type Found = Extract<FoodAnswer, { ok: true }>
export function EstimatePanel({ foods, onAdd, goTo, firstPhoto }: SourceProps) {
  const picker = usePhoto(firstPhoto)
  const { photo } = picker
  const [text, setText] = useState('')
  const [oil, setOil] = useState<Oil>('normal')
  const [found, setFound] = useState<Found | null>(null)
  const [answer, setAnswer] = useState('')
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const { busy, ask, cancel } = useAi('food')
  const agreed = useLiveQuery(async () => (await db().meta.get(AGREED))?.value === true)

  const send = async (words: string) => {
    setAsking(false); setError('')
    const reply = await ask({ photo, text: words.trim(), oil })
    if (!reply) return
    const result = reply.ok ? readAnswer(reply.data) : reply
    if (!result.ok) return setError(result.error)
    setText(words); setAnswer(''); setFound(result)
  }
  const agree = () => { void db().meta.put({ key: AGREED, value: true }).catch(() => {}); void send(text) }
  const failed = error && <div className="space-y-2"><Notice tone="bad">{error}</Notice><Button className="w-full" onClick={() => goTo('manual')}>Type it in instead</Button></div>

  if (busy) return <AiBusy text="Estimating the calories." onCancel={cancel} />
  if (asking) return <PhotoNote onYes={agree} onNo={() => setAsking(false)} />
  if (found) return (
    <div className="space-y-4">
      {found.blurry && <Notice tone="warn">The photo was blurry, so check this list closely.</Notice>}
      {found.question && <Question question={found.question} answer={answer} onType={setAnswer} onAsk={() => void send(withAnswer(text, found.question ?? '', answer))} />}
      {failed}
      <EstimateList items={found.items} source={photo ? 'photo' : 'text'} foods={foods} back="Change photo or text" onBack={() => { setFound(null); setAnswer(''); setError('') }} onChange={(items) => setFound({ ...found, items })} onAdd={onAdd} />
    </div>
  )
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (photo && !agreed && !DEMO_SITE) setAsking(true); else void send(text) }}>
      <PhotoPicker {...picker} />
      <label className="block">
        <span className="mb-1 block font-medium">{photo ? 'Describe it (optional)' : 'Or describe what you ate'}</span>
        <textarea rows={2} maxLength={TEXT_MAX} placeholder="2 eggs and a slice of toast" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-2xl border border-line bg-bg px-3 py-2 text-ink placeholder:text-soft" />
      </label>
      <div className="space-y-2">
        <p className="font-medium">Oil or ghee</p>
        <Choices label="Oil or ghee" options={OILS} value={oil} onChange={setOil} />
      </div>
      {failed}
      <Button look="main" type="submit" className="w-full" disabled={agreed === undefined || picker.state === 'preparing' || (!photo && !text.trim())}>Estimate calories</Button>
    </form>
  )
}
