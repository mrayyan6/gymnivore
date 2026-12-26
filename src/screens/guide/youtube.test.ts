import { describe, expect, it } from 'vitest'
import { embedUrl, isVideoId, searchUrl, videoIdFrom, withVideo } from './youtube'

const ID = 'aB3_-xYz901'

describe('videoIdFrom', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`, `https://youtube.com/watch?v=${ID}&t=42s&list=PL1`, `https://m.youtube.com/watch?app=desktop&v=${ID}`, `http://www.youtube.com/watch?v=${ID}#t=3`,
    `https://youtu.be/${ID}`, `https://youtu.be/${ID}?si=abc123`, `https://www.youtube.com/shorts/${ID}`, `https://youtube.com/shorts/${ID}/?feature=share`,
    `https://www.youtube.com/embed/${ID}`, `https://www.youtube-nocookie.com/embed/${ID}?rel=0`, `youtu.be/${ID}`, `  https://youtu.be/${ID}\n`, `HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`,
  ])('reads %s', (link) => expect(videoIdFrom(link)).toBe(ID))

  it.each([
    '', ' ', 'hello', ID, 'https://', 'https://www.youtube.com/', 'https://www.youtube.com/watch', 'https://www.youtube.com/watch?v=',
    `https://youtube.com.evil.com/watch?v=${ID}`, `https://evil.com/watch?v=${ID}`, `https://youtube.com@evil.com/watch?v=${ID}`, `https://evil.com@youtube.com/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`, `https://evil.com/?u=https://youtu.be/${ID}`, `https://evil.com/youtu.be/${ID}`, `https://youtube.com:8080/watch?v=${ID}`,
    `javascript:alert(1)//youtu.be/${ID}`, `data:text/html,https://youtu.be/${ID}`, `ftp://youtu.be/${ID}`, `file://youtu.be/${ID}`,
    'https://youtu.be/aB3_-xYz90', 'https://youtu.be/aB3_-xYz9012', `https://youtu.be/${ID}/extra`, `https://www.youtube.com/embed/${ID}/x`, `https://www.youtube.com/shorts/../${ID}`,
    `https://www.youtube.com/channel/${ID}`, `https://www.youtube.com/watch?v=${ID}&v=${ID}`, `https://www.youtube.com/watch/x?v=${ID}`,
    'https://youtu.be/aB3"onload=', 'https://www.youtube.com/watch?v=<script>al', 'https://www.youtube.com/watch?v=aB3_-xYz90%22', 'https://www.youtube.com/watch?v=aB3_-xYz901%0A', 'https://youtu.be/%2E%2E%2Fabcde',
    `https://youtu.be/${ID}?${'x'.repeat(600)}`,
  ])('refuses %s', (link) => expect(videoIdFrom(link)).toBeNull())
})

it('checks stored ids again before they reach the player', () => {
  expect(isVideoId(ID)).toBe(true)
  for (const bad of [undefined, '', `${ID}\n`, 'aB3/../yz901', `${ID}?x`]) expect(isVideoId(bad)).toBe(false)
  expect(embedUrl(ID)).toBe(`https://www.youtube-nocookie.com/embed/${ID}?playsinline=1&autoplay=1`)
})
it('escapes the exercise name in the search link', () => expect(new URL(searchUrl('Curl & press #1')).searchParams.get('search_query')).toBe('Curl & press #1 exercise proper form'))
it('adds, changes and removes one video without touching the others', () => {
  const before = { plank: 'xxxxxxxxxxx' }
  expect(withVideo(before, 'pushdown', ID)).toEqual({ plank: 'xxxxxxxxxxx', pushdown: ID })
  expect(withVideo(before, 'plank', ID)).toEqual({ plank: ID })
  expect(withVideo(before, 'plank', null)).toEqual({})
  expect(before).toEqual({ plank: 'xxxxxxxxxxx' })
})
