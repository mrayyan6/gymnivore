import { describe, expect, it } from 'vitest'
import { EXERCISES } from './exercises'
import { GUIDES } from './guides'

describe('exercise guides', () => {
  it('has a guide for every exercise', () => expect(EXERCISES.filter((e) => !Object.hasOwn(GUIDES, e.id)).map((e) => e.id)).toEqual([]))
  it('has no guide without an exercise', () => {
    const ids = new Set(EXERCISES.map((e) => e.id))
    expect(Object.keys(GUIDES).filter((id) => !ids.has(id))).toEqual([])
  })
  it.each(Object.entries(GUIDES))('%s is complete and short', (_, g) => {
    expect(g.steps.length).toBeGreaterThanOrEqual(3)
    expect(g.steps.length).toBeLessThanOrEqual(5)
    expect(g.mistakes).toHaveLength(2)
    for (const line of [...g.steps, ...g.mistakes, g.feel]) {
      expect(line).toMatch(/^[A-Z].*\.$/)
      expect(line.length).toBeLessThanOrEqual(160)
      expect(line).not.toMatch(/-{2}|[\u2013\u2014!]/)
    }
  })
})
