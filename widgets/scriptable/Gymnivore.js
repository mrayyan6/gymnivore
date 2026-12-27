// Gymnivore widget for Scriptable. Works as a small and a medium home screen widget.
// Run it once inside Scriptable to paste the token. Run it again later to change the token.

// CHANGE THIS: the address of your own site, without a slash at the end.
const SITE = 'https://gymnivore.example.com'
const KEY = 'gymnivore-widget-token'
const REFRESH_MINUTES = 30

// The same colours as the app: light first, then dark.
const colour = (light, dark) => Color.dynamic(new Color(light), new Color(dark))
const CARD = colour('#fff6e6', '#0b0d11')
const INK = colour('#191c21', '#f5f2ea')
const SOFT = colour('#5b5f66', '#a4a9b2')
const LINE = colour('#e4d9c2', '#262b34')
const MAIN = colour('#ffd23f', '#ffd23f')
const WHITE = colour('#ffffff', '#ffffff')
/** The solid card of the next exercise, in the colour of its muscle */
const FILLS = { chest: '#b92d25', back: '#1d55d8', shoulders: '#8a6200', biceps: '#1a7340', triceps: '#7a3fc0', forearms: '#a04f18', abs: '#0b727d', legs: '#55606e' }
const BAD = colour('#c8342b', '#ff7a70')
/** Too many calories. Black, and a grey that still shows on the dark widget. */
const OVER = colour('#000000', '#000000')
/** Up to this much under or over the target is fine */
const KCAL_RANGE = 200
const PLATES = {
  Chest: colour('#c8342b', '#ff7a70'), Back: colour('#1d55d8', '#7ba3ff'), Shoulders: colour('#e0a800', '#ffd23f'), Biceps: colour('#1c7a43', '#63cf8d'),
  Triceps: colour('#7a3fc0', '#bd93f7'), Forearms: colour('#a8541a', '#f0985a'), Abs: colour('#0b7a85', '#4fc8d3'), Legs: colour('#5a6472', '#a9b4c4'),
}

// Token

const readToken = () => (Keychain.contains(KEY) ? Keychain.get(KEY) : null)

async function askForToken() {
  const box = new Alert()
  box.title = 'Gymnivore token'
  box.message = 'In Gymnivore, open Settings, then Home screen widget, and add this phone. Paste the token here.'
  box.addSecureTextField('Token')
  box.addAction('Save')
  box.addCancelAction('Cancel')
  if ((await box.presentAlert()) === -1) return
  const token = box.textFieldValue(0).replace(/\s/g, '')
  if (!/^[\w-]{43,100}$/.test(token)) return say('That is not a full token. Copy it again from Gymnivore.')
  Keychain.set(KEY, token)
  forget()
}

async function say(text) {
  const box = new Alert()
  box.message = text
  box.addAction('OK')
  await box.presentAlert()
}

// Last good answer, kept on this phone only

const files = FileManager.local()
const cachePath = files.joinPath(files.documentDirectory(), 'gymnivore-widget.json')
const keep = (day) => files.writeString(cachePath, JSON.stringify({ day, at: Date.now() }))
const forget = () => { if (files.fileExists(cachePath)) files.remove(cachePath) }
function lastGood() {
  try { return files.fileExists(cachePath) ? JSON.parse(files.readString(cachePath)) : null } catch { return null }
}

// Server

/** Gives the numbers to show, when they came in, and what went wrong if something did. */
async function load(token) {
  let problem = 'offline'
  try {
    const request = new Request(`${SITE}/api/widget`)
    request.headers = { Authorization: `Bearer ${token}` }
    request.timeoutInterval = 10
    // A redirect could carry the token to another server.
    request.onRedirect = () => null
    const day = await request.loadJSON()
    const status = request.response.statusCode
    if (status === 200 && day && typeof day.workout === 'string') { keep(day); return { day, at: Date.now(), problem: null } }
    if (status === 401) problem = 'refused'
  } catch { /* No internet, or an answer that is not from Gymnivore */ }
  return { day: null, at: null, ...lastGood(), problem }
}

// Texts, the same words as the Android widget

const number = (n) => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ',')
const leftOver = (n) => (n < 0 ? 'over' : 'left')
const lowerFirst = (s) => s.slice(0, 1).toLowerCase() + s.slice(1)
const muscles = (d) => { const s = (d.muscles || []).join(', '); return s.slice(0, 1) + s.slice(1).toLowerCase() }
const nextName = (d) => (d.next ? d.next.name : !d.sets_planned ? (/^Starts /.test(d.workout) ? 'Rest until then' : 'Nothing planned') : d.sets_done < d.sets_planned ? 'Workout finished' : 'All sets logged')
const sets = (d) => (d.sets_planned ? `${d.sets_done} of ${d.sets_planned}` : '0')
const setsLabel = (d) => (d.sets_planned ? 'sets done' : 'sets planned')
const week = (d, words = 'this week') => (d.week_planned || d.week_done ? `${d.week_done} of ${d.week_planned} ${words}` : 'No workouts this week')
/** How full a bar is, from 0 to 1. null means there is nothing to compare with, so no bar. */
const part = (n, all) => (all > 0 ? Math.min(1, Math.max(0, n / all)) : null)
const eaten = (left, target) => (left == null || target == null ? null : part(target - left, target))

function food(d) {
  const parts = []
  if (d.kcal_left != null) parts.push(`${number(d.kcal_left)} kcal ${leftOver(d.kcal_left)}`)
  if (d.protein_left != null) parts.push(`${number(d.protein_left)} g ${leftOver(d.protein_left)}`)
  return parts.join(', ') || 'No food targets'
}

function format(date, pattern) {
  const f = new DateFormatter()
  f.locale = 'en_GB'
  f.dateFormat = pattern
  return f.string(date)
}

/** The time comes first, because a small widget cuts the end off. Numbers from another day carry their date, so an old workout never looks like today's. */
function status({ at, problem }) {
  const then = new Date(at)
  const sameDay = then.toDateString() === new Date().toDateString()
  const updated = sameDay ? `Updated ${format(then, 'HH:mm')}` : `From ${format(then, 'd MMM, HH:mm')}`
  if (problem === 'offline') return `${updated}. Offline`
  if (problem === 'refused') return `${updated}. Open Gymnivore`
  return updated
}

const EMPTY = {
  offline: 'Gymnivore could not be reached. It tries again by itself.',
  refused: 'No numbers for today yet. Open Gymnivore once, or check that the token is still active.',
}

// Drawing

function text(parent, value, size, { bold = false, colour = INK } = {}) {
  const t = parent.addText(value)
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size)
  t.textColor = colour
  t.lineLimit = 1
  t.minimumScaleFactor = 0.7
  return t
}

/** The width is fixed, because Scriptable cannot fill what is left. */
function bar(parent, full, width, colour) {
  if (full == null) return
  parent.addSpacer(3)
  const track = parent.addStack()
  track.size = new Size(width, 5)
  track.cornerRadius = 2.5
  track.backgroundColor = LINE
  track.layoutHorizontally()
  if (full > 0) {
    const fill = track.addStack()
    fill.size = new Size(Math.max(5, Math.round(width * full)), 5)
    fill.cornerRadius = 2.5
    fill.backgroundColor = colour
  }
  if (full < 1) track.addSpacer()
}

/** Every muscle with its plate. When they do not all fit, the names as plain text. */
function plates(parent, d) {
  const names = d.muscles || []
  if (!names.length) return
  if (names.join('').length * 6 + names.length * 22 > MEDIUM) return text(parent, muscles(d), 11, { colour: SOFT })
  const row = parent.addStack()
  row.centerAlignContent()
  row.spacing = 4
  for (const name of names) {
    const plate = row.addStack()
    plate.size = new Size(9, 9)
    plate.cornerRadius = 4.5
    plate.borderWidth = 3
    plate.borderColor = PLATES[name] || SOFT
    text(row, name, 11, { colour: SOFT })
    row.addSpacer(4)
  }
}

function newWidget() {
  const w = new ListWidget()
  w.backgroundColor = CARD
  w.url = SITE
  w.setPadding(12, 14, 12, 14)
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000)
  return w
}

function messageWidget(message) {
  const w = newWidget()
  text(w, 'Gymnivore', 14, { bold: true })
  w.addSpacer(4)
  const t = text(w, message, 12)
  t.lineLimit = 6
  return w
}

/** The next exercise in its own box, which is the thing to read between two sets. */
function nextBox(parent, d) {
  const box = parent.addStack()
  const fill = FILLS[(d.next && d.next.muscle) || String((d.muscles || [])[0] || '').toLowerCase()] || FILLS.back
  box.backgroundColor = colour(fill, fill)
  box.cornerRadius = 14
  box.centerAlignContent()
  return box
}

function smallWidget(result) {
  const d = result.day, w = newWidget()
  w.setPadding(8, 12, 8, 12)
  text(w, d.workout, 16, { bold: true })
  if (d.muscles && d.muscles.length) text(w, muscles(d), 10, { colour: SOFT })
  w.addSpacer(3)
  const box = nextBox(w, d)
  box.setPadding(4, 8, 4, 8)
  const lines = box.addStack()
  lines.layoutVertically()
  text(lines, d.next ? `Next: ${nextName(d)}` : nextName(d), 12, { bold: true, colour: WHITE })
  if (d.next) text(lines, d.next.target, 19, { bold: true, colour: WHITE })
  box.addSpacer()
  w.addSpacer(3)
  text(w, `${sets(d)} ${setsLabel(d)}`, 11, { bold: true })
  bar(w, part(d.sets_done, d.sets_planned), SMALL, MAIN)
  w.addSpacer(3)
  text(w, food(d), 11, { bold: true })
  text(w, `${status(result)}. ${week(d)}`, 10, { colour: SOFT })
  return w
}

/** Widths inside the padding, small enough for every iPhone with iOS 17 */
const SMALL = 116
const MEDIUM = 278
const STAT = 84

function stat(row, value, label, full, colour) {
  const box = row.addStack()
  box.layoutVertically()
  text(box, value, 17, { bold: true })
  text(box, label, 11, { colour: SOFT })
  bar(box, full, STAT, colour)
}

function mediumWidget(result) {
  const d = result.day, w = newWidget()
  w.setPadding(8, 14, 8, 14)
  text(w, d.workout, 19, { bold: true })
  plates(w, d)
  w.addSpacer(3)
  const box = nextBox(w, d)
  box.setPadding(4, 10, 4, 10)
  // A long name shrinks first, so the target stays whole.
  text(box, d.next ? `Next: ${nextName(d)}` : nextName(d), 14, { bold: true, colour: WHITE }).minimumScaleFactor = 0.5
  box.addSpacer()
  if (d.next) text(box, d.next.target, 21, { bold: true, colour: WHITE })
  w.addSpacer(3)
  const row = w.addStack()
  row.topAlignContent()
  stat(row, sets(d), setsLabel(d), part(d.sets_done, d.sets_planned), MAIN)
  row.addSpacer()
  stat(row, d.kcal_left == null ? 'Not set' : number(d.kcal_left), d.kcal_left == null ? 'calories target' : `kcal ${leftOver(d.kcal_left)}`, eaten(d.kcal_left, d.kcal_target), d.kcal_left > KCAL_RANGE ? BAD : d.kcal_left < -KCAL_RANGE ? OVER : PLATES.Shoulders)
  row.addSpacer()
  stat(row, d.protein_left == null ? 'Not set' : `${number(d.protein_left)} g`, d.protein_left == null ? 'protein target' : `protein ${leftOver(d.protein_left)}`, eaten(d.protein_left, d.protein_target), PLATES.Biceps)
  w.addSpacer(3)
  text(w, `${status(result)}. ${week(d, 'workouts this week')}${d.goal ? `. Goal: ${lowerFirst(d.goal)}` : ''}`, 10, { colour: SOFT })
  return w
}

// Start

if (config.runsInApp) {
  if (readToken()) {
    const menu = new Alert()
    menu.title = 'Gymnivore'
    menu.addAction('Show the widget')
    menu.addAction('Change the token')
    menu.addDestructiveAction('Remove the token')
    menu.addCancelAction('Close')
    const choice = await menu.presentAlert()
    if (choice === 1) await askForToken()
    if (choice === 2) { Keychain.remove(KEY); forget() }
  } else await askForToken()
}

const token = readToken()
const family = config.widgetFamily || 'medium'
let widget
if (!token) widget = messageWidget('Open Scriptable and run this script once to paste your token.')
else {
  const result = await load(token)
  widget = !result.day ? messageWidget(EMPTY[result.problem]) : family === 'small' ? smallWidget(result) : mediumWidget(result)
}

if (config.runsInApp) await widget.presentMedium()
Script.setWidget(widget)
Script.complete()
