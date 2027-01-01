import { expect, test } from 'vitest'
import { armAngle, armProgress, bearing, FIRST_GROOVE, LAST_GROOVE, turned } from './turntable'

test('the needle moves from the edge towards the label as the song plays', () => {
  expect(FIRST_GROOVE).toBeGreaterThan(8) // clear of the arm's rest
  expect(LAST_GROOVE).toBeGreaterThan(FIRST_GROOVE + 10)
  for (const p of [0, 0.25, 0.5, 1]) expect(armProgress(armAngle(p))).toBeCloseTo(p)
  expect(armAngle(NaN)).toBe(armAngle(0)) // length not known yet
  expect(armProgress(0)).toBeCloseTo(0)
  expect(armProgress(90)).toBeCloseTo(1)
})

test('turning is measured the short way round', () => {
  const o = { x: 0, y: 0 }
  expect(bearing(o, { x: 1, y: 0 })).toBe(90)
  expect(turned(170, -170)).toBe(20)
  expect(turned(-170, 170)).toBe(-20)
})
