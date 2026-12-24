import { NeedsFeature } from '@/components'

import { json, serve } from '../support/signedIn/server'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import fc from 'fast-check'
import { Text } from 'react-native'

const mockPush = jest.fn()
let mockComeBack: () => void = () => undefined
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: (effect: () => void) => {
    mockComeBack = effect
    jest.requireActual('react').useEffect(effect, [effect])
  },
}))

type Told = 'held' | 'not held' | 'unreachable'
const shownFor = { held: 'inside', 'not held': 'paywall-heading', unreachable: 'needs-feature-unknown' }

afterAll(() => {
  delete process.env.EXPO_PUBLIC_BILLING_ENABLED
})

describe('a screen that needs a feature', () => {
  it('opens for whoever holds it, sells it to whoever does not, and an answer that never came changes nothing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom<Told>('held', 'not held', 'unreachable'), { minLength: 1, maxLength: 4 }),
        fc.boolean(),
        fc.boolean(),
        async (told, sold, leaves) => {
          process.env.EXPO_PUBLIC_BILLING_ENABLED = String(sold)
          mockPush.mockClear()
          let now: Told = told[0]
          serve(() => (now === 'unreachable' ? json(503, {}) : json(200, [{ name: 'pro', held: now === 'held' }])))
          const view = await render(
            <NeedsFeature feature="pro">
              <Text testID="inside">Inside</Text>
            </NeedsFeature>
          )
          let shown = now
          for (const next of told.slice(1)) {
            now = next
            if (screen.queryByTestId('needs-feature-retry'))
              await fireEvent.press(screen.getByTestId('needs-feature-retry'))
            else await act(async () => mockComeBack())
            if (next !== 'unreachable') shown = next
          }
          await act(async () => undefined)
          for (const [state, id] of Object.entries(shownFor)) {
            expect(Boolean(screen.queryByTestId(id))).toBe(state === shown)
          }
          if (shown === 'not held') {
            expect(Boolean(screen.queryByTestId('paywall-plans'))).toBe(sold)
            if (sold) {
              await fireEvent.press(screen.getByTestId('paywall-plans'))
              expect(mockPush).toHaveBeenCalledWith('/profile/membership')
            }
          }
          const asking = mockComeBack
          await view.unmount()
          // Whatever it hears once gone, it does nothing with.
          if (leaves) await act(async () => asking())
        }
      ),
      {
        examples: [
          [['held', 'unreachable'], true, true],
          [['not held', 'held'], true, false],
          [['not held'], true, false],
          [['not held'], false, false],
          [['unreachable', 'unreachable', 'held'], true, false],
        ],
      }
    )
  })
})
