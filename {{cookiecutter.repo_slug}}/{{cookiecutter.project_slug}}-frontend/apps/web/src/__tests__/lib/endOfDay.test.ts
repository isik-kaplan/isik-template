import { endOfDay } from '@/lib/endOfDay'

import { expect, it } from 'vitest'

it('ends with the day picked, where the picker is, and never without one', () => {
  expect(new Date(endOfDay('2026-03-04')!)).toEqual(new Date(2026, 2, 4, 23, 59, 59))
  expect(endOfDay('')).toBeNull()
})
