import { useDayNames } from '@/lib/useDayNames'

import { renderHook } from '@testing-library/react-native'
import fc from 'fast-check'

afterEach(() => {
  jest.useRealTimers()
})

it('calls the day a moment falls on today, yesterday or by its date, with the year once it is another', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'setTimeout'] })
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 800 }), async (back) => {
      const now = new Date(2027, 1, 10, 12)
      jest.setSystemTime(now)
      const at = new Date(2027, 1, 10 - back, 12)
      const { result } = await renderHook(() => useDayNames())

      const said = result.current.named(result.current.dayOf(at.toISOString()))

      if (back < 2) expect(said).toBe(['Today', 'Yesterday'][back])
      else {
        expect(said).toContain(at.toLocaleDateString('en', { month: 'long', day: 'numeric' }))
        expect(said.includes(String(at.getFullYear()))).toBe(at.getFullYear() !== 2027)
      }
    }),
    { examples: [[0], [1], [2], [60]] }
  )
})
