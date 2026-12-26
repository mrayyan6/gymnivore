const ID = /^[A-Za-z0-9_-]{11}$/
const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])
const SHORT = new Set(['youtu.be', 'www.youtu.be'])

export const isVideoId = (id: string | undefined): id is string => id !== undefined && ID.test(id)

function toUrl(text: string) {
  try { return new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`) } catch { return null }
}

/** The video id from a watch, youtu.be, shorts or embed link. Anything else gives null. */
export function videoIdFrom(text: string): string | null {
  const url = text.length <= 500 ? toUrl(text.trim()) : null
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
  let id: string | undefined
  if (SHORT.has(url.hostname)) id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1]
  else if (YOUTUBE.has(url.hostname)) {
    const all = url.searchParams.getAll('v')
    id = url.pathname === '/watch' ? (all.length === 1 ? all[0] : undefined) : /^\/(?:shorts|embed)\/([^/]+)\/?$/.exec(url.pathname)?.[1]
  }
  return isVideoId(id) ? id : null
}

export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&autoplay=1`
export const searchUrl = (exerciseName: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseName} exercise proper form`)}`

/** The video to show: the one the user saved, or else the default one */
export function pickVideo(saved: Record<string, string>, defaults: Record<string, { id: string; by: string }>, exerciseId: string): { id: string | null; own: boolean; by: string } {
  const mine = Object.hasOwn(saved, exerciseId) ? saved[exerciseId] : undefined
  if (isVideoId(mine)) return { id: mine, own: true, by: '' }
  const standard = Object.hasOwn(defaults, exerciseId) ? defaults[exerciseId] : undefined
  return { id: standard?.id ?? null, own: false, by: standard?.by ?? '' }
}

/** A copy of the saved videos with one added or, with null, taken out. */
export function withVideo(videos: Record<string, string>, exerciseId: string, videoId: string | null): Record<string, string> {
  const rest = Object.fromEntries(Object.entries(videos).filter(([id]) => id !== exerciseId))
  return videoId ? { ...rest, [exerciseId]: videoId } : rest
}
