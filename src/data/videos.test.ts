import { describe, expect, it } from 'vitest'
import { isVideoId, pickVideo } from '@/screens/guide/youtube'
import { EXERCISES } from './exercises'
import { VIDEOS } from './videos'

describe('default videos', () => {
  it('has one for every exercise and no others', () => expect(Object.keys(VIDEOS).sort()).toEqual(EXERCISES.map((e) => e.id).sort()))
  it('uses real looking ids, each only once', () => {
    const ids = Object.values(VIDEOS).map((v) => v.id)
    expect(ids.filter((id) => !isVideoId(id))).toEqual([])
    expect(new Set(ids).size).toBe(ids.length)
    expect(Object.values(VIDEOS).filter((v) => !v.by)).toEqual([])
  })
  it('lets a saved video win, and ignores a broken one', () => {
    expect(pickVideo({ plank: 'aaaaaaaaaaa' }, VIDEOS, 'plank')).toEqual({ id: 'aaaaaaaaaaa', own: true, by: '' })
    expect(pickVideo({ plank: 'broken' }, VIDEOS, 'plank')).toMatchObject({ id: VIDEOS.plank!.id, own: false })
    expect(pickVideo({}, VIDEOS, 'made_up')).toEqual({ id: null, own: false, by: '' })
  })
})
