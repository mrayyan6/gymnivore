/** Calendar dates are plain YYYY-MM-DD strings in the phone's own time zone. Never derive them from a UTC timestamp. */
const pad = (n: number) => String(n).padStart(2, '0')
export const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => toDate(new Date())
/** Noon avoids daylight saving edges */
export const fromDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const addDays = (s: string, n: number) => { const d = fromDate(s); d.setDate(d.getDate() + n); return toDate(d) }
export const daysBetween = (a: string, b: string) => Math.round((fromDate(b).getTime() - fromDate(a).getTime()) / 86_400_000)
/** 1 is Monday, 7 is Sunday */
export const weekdayOf = (s: string) => ((fromDate(s).getDay() + 6) % 7) + 1
export const monthOf = (s: string) => `${s.slice(0, 7)}-01`
export const formatDate = (s: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => fromDate(s).toLocaleDateString('en-GB', o)
