import { readFileSync } from 'node:fs'
import { beforeEach, expect, it } from 'vitest'
import type { WidgetDay } from './snapshot'

/** Runs the iPhone script with simple stand ins for Scriptable's own objects. */
const code = readFileSync(new URL('../../widgets/scriptable/Gymnivore.js', import.meta.url), 'utf8')
const SITE = code.match(/const SITE = '(.+)'/)![1]
type Run = (...args: unknown[]) => Promise<void>
const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => Run
const TOKEN = 'a'.repeat(43)
const day: WidgetDay = { workout: 'Upper body', muscles: ['Abs', 'Chest'], next: { name: 'Lat pulldown', target: '40 kg x 11' }, sets_done: 4, sets_planned: 17, kcal_left: 1250, protein_left: -5, kcal_target: 2500, protein_target: 100, goal: 'Abs', week_done: 2, week_planned: 4 }

let keychain: Map<string, string>, files: Map<string, string>, typed: string, choices: number[], asked: { url: string; headers?: Record<string, string> }[]
beforeEach(() => { keychain = new Map(); files = new Map(); typed = ''; choices = []; asked = [] })

type Reply = { status: number; body: unknown } | 'offline'
async function run(reply: Reply, where: { family?: string; inApp?: boolean } = {}) {
  const texts: string[] = [], widths: number[] = []
  const Size = class { constructor(public width: number, public height: number) { if (height === 5) widths.push(width) } }
  const node = (): Record<string, unknown> => ({ addText: (t: string) => { texts.push(t); return {} }, addStack: node, addSpacer: () => {}, layoutVertically: () => {}, layoutHorizontally: () => {}, centerAlignContent: () => {}, topAlignContent: () => {}, setPadding: () => {}, presentMedium: async () => {} })
  let shown: Record<string, unknown> | null = null
  const Request = class {
    headers?: Record<string, string>; response = { statusCode: 0 }
    constructor(public url: string) { asked.push(this) }
    async loadJSON() { if (reply === 'offline') throw new Error('offline'); this.response.statusCode = reply.status; return reply.body }
  }
  const Alert = class { addAction() {} addCancelAction() {} addDestructiveAction() {} addSecureTextField() {} textFieldValue() { return typed } async presentAlert() { return choices.shift() ?? 0 } }
  const DateFormatter = class { dateFormat = ''; string(d: Date) { return this.dateFormat === 'HH:mm' ? d.toTimeString().slice(0, 5) : 'another day' } }
  const globals = {
    Color: Object.assign(class {}, { dynamic: () => ({}) }), Font: { boldSystemFont: () => ({}), systemFont: () => ({}) }, ListWidget: function ListWidget() { return node() },
    Keychain: { contains: (k: string) => keychain.has(k), get: (k: string) => keychain.get(k), set: (k: string, v: string) => keychain.set(k, v), remove: (k: string) => keychain.delete(k) },
    FileManager: { local: () => ({ documentDirectory: () => '/docs', joinPath: (a: string, b: string) => `${a}/${b}`, fileExists: (p: string) => files.has(p), readString: (p: string) => files.get(p), writeString: (p: string, s: string) => files.set(p, s), remove: (p: string) => files.delete(p) }) },
    Size, Request, Alert, DateFormatter, config: { runsInApp: !!where.inApp, widgetFamily: where.family ?? 'medium' }, Script: { setWidget: (w: Record<string, unknown>) => { shown = w }, complete: () => {} },
  }
  await new AsyncFunction(...Object.keys(globals), code)(...Object.values(globals))
  expect(shown).not.toBeNull()
  return { text: texts.join(' | '), widths, url: (shown as { url?: string } | null)?.url }
}

it.each(['small', 'medium'])('shows all six items in the %s widget, and opens the site', async (family) => {
  keychain.set('gymnivore-widget-token', TOKEN)
  const { text, url } = await run({ status: 200, body: day }, { family })
  for (const part of ['Upper body', ...(family === 'small' ? ['Abs, chest'] : ['Abs', 'Chest']), 'Next: Lat pulldown', '40 kg x 11', '4 of 17', '1,250', '5 g', 'over', '2 of 4', 'Updated ']) expect(text).toContain(part)
  expect(text).toMatch(/abs/i); if (family === 'medium') expect(text).toContain('Goal: abs'); expect(text).not.toMatch(/undefined|null|NaN|Offline/)
  expect(url).toBe(SITE)
  expect(asked).toMatchObject([{ url: `${SITE}/api/widget`, headers: { Authorization: `Bearer ${TOKEN}` } }])
  expect([...files.values()].join()).not.toContain(TOKEN)
})
it('draws bars for what was eaten, and none without a target or on a site that sends no targets', async () => {
  keychain.set('gymnivore-widget-token', TOKEN)
  const bars = async (o: Partial<WidgetDay>) => (await run({ status: 200, body: { ...day, ...o } })).widths
  expect(await bars({})).toEqual([84, 20, 84, 42, 84, 84])
  expect(await bars({ kcal_target: undefined, protein_target: undefined })).toEqual([84, 20])
  expect(await bars({ kcal_target: 0, protein_left: null, protein_target: null, sets_done: 0, sets_planned: 0 })).toEqual([])
})
it('keeps the last numbers with their time when offline or refused, and keeps the token', async () => {
  keychain.set('gymnivore-widget-token', TOKEN)
  await run({ status: 200, body: day })
  expect((await run('offline')).text).toMatch(/Upper body.*Updated \d\d:\d\d\. Offline/)
  expect((await run({ status: 401, body: { error: 'No access' } })).text).toMatch(/Upper body.*Updated \d\d:\d\d\. Open Gymnivore/)
  expect((await run({ status: 503, body: { error: 'Not available' } })).text).toContain('Offline')
  files.set('/docs/gymnivore-widget.json', JSON.stringify({ day, at: Date.now() - 86_400_000 }))
  expect((await run('offline')).text).toContain('From another day. Offline')
  expect(keychain.size).toBe(1)
})
it('copes with missing targets, a rest day and no saved answer', async () => {
  keychain.set('gymnivore-widget-token', TOKEN)
  const rest: WidgetDay = { ...day, workout: 'Rest day', muscles: [], next: null, sets_done: 0, sets_planned: 0, kcal_left: null, protein_left: null, goal: null }
  for (const family of ['small', 'medium']) { const { text } = await run({ status: 200, body: rest }, { family }); expect(text).toContain('Nothing planned'); expect(text).not.toMatch(/undefined|null|NaN/) }
  files.clear()
  expect((await run('offline')).text).toContain('could not be reached')
  expect((await run({ status: 401, body: { error: 'No access' } })).text).toContain('No numbers for today yet')
})
it('asks for the token only inside the app, and refuses half of one', async () => {
  expect((await run('offline')).text).toContain('run this script once')
  expect(asked).toEqual([])
  typed = 'abc'; await run('offline', { inApp: true }); expect(keychain.size).toBe(0)
  typed = ` ${TOKEN}\n`; await run({ status: 200, body: day }, { inApp: true })
  expect(keychain.get('gymnivore-widget-token')).toBe(TOKEN)
  choices = [2]; await run('offline', { inApp: true }); expect(keychain.size).toBe(0); expect(files.size).toBe(0)
})
