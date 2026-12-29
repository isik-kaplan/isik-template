import Membership from '@/app/(authenticated)/profile/membership'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const mockSubscriptions = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ subscriptions: () => mockSubscriptions() }) }))
const SIGNED_IN = { data: { data: { user: { id: 7 } } } }
const mockSession = jest.fn(async () => SIGNED_IN)
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ session: () => mockSession() }) }))
const mockStore = { configure: jest.fn(), offers: jest.fn(), buy: jest.fn(), restore: jest.fn(), manage: jest.fn() }
// As the real one does, it hands the screen what it holds before answering.
const mockUnlock = jest.fn(async (onFeatures: (features: string[]) => void): Promise<unknown> => {
  onFeatures([])
  return { features: [], confirmed: true }
})
jest.mock('@/lib/purchases', () => ({
  // Read when first used: the screen's import runs before this file's constants are set.
  get store() {
    return mockStore
  },
  unlock: (onFeatures: (features: string[]) => void) => mockUnlock(onFeatures),
  soldElsewhere: (soldBy: string) => (soldBy === 'STRIPE' ? 'membershipInAnotherStore' : null),
}))

function deferred() {
  let resolve: () => void = () => {}
  const promise = new Promise<void>((settle) => (resolve = settle))
  return { promise, resolve }
}

const OFFERS = [
  { period: 'monthly', price: '$5', amount: 5, perMonth: null, pack: {} },
  { period: 'yearly', price: '$50', amount: 50, perMonth: '$4.17', pack: {} },
]
const subscription = fc.record({
  id: fc.constant('s'),
  product: fc.constantFrom('pro', 'plus'),
  period: fc.constantFrom('monthly', 'yearly', ''),
  store: fc.constantFrom('APP_STORE', 'STRIPE', ''),
  renews: fc.boolean(),
  in_trial: fc.boolean(),
  billing_issue: fc.boolean(),
  expires_at: fc.option(fc.constantFrom('2031-01-01T00:00:00Z', '2032-06-15T12:00:00Z'), { nil: null }),
})
// What they do next: buy, with what the store answers, or restore, finding something or not.
const step = fc.oneof(
  fc.record({ buy: fc.constantFrom('bought', 'cancelled', 'failed') }),
  fc.record({ restore: fc.boolean() })
)

describe('the membership screen', () => {
  it('shows what the store last told the backend, and what each answer of the store comes to', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(subscription, { nil: undefined }),
        fc.boolean(),
        step,
        async (current, selling, chosen) => {
          jest.clearAllMocks()
          mockSubscriptions.mockResolvedValue({ data: { results: current ? [current] : [] } })
          mockStore.configure.mockResolvedValue(selling)
          mockStore.offers.mockResolvedValue(OFFERS)
          const view = await render(<Membership />)
          await waitFor(() => expect(screen.getByTestId('membership')).toBeTruthy())

          expect(screen.queryByTestId('membership-none') === null).toBe(current !== undefined)
          expect(screen.queryByTestId('membership-billing-issue') !== null).toBe(current?.billing_issue ?? false)
          expect(screen.queryByTestId('membership-current-until') !== null).toBe(Boolean(current?.expires_at))
          expect(screen.queryByTestId('membership-not-sold') !== null).toBe(!selling)
          expect(screen.queryByTestId('membership-manage') !== null).toBe(
            selling && current !== undefined && current.store !== 'STRIPE'
          )
          expect(screen.queryByTestId('membership-manage-elsewhere') !== null).toBe(
            selling && current?.store === 'STRIPE'
          )
          expect(screen.queryByTestId('membership-buy-monthly') !== null).toBe(selling && current === undefined)
          if (!selling) return void (await view.unmount())
          if (current && current.store !== 'STRIPE') {
            await fireEvent.press(screen.getByTestId('membership-manage'))
            expect(mockStore.manage).toHaveBeenCalledTimes(1)
          }

          let said: string | null | undefined
          if ('buy' in chosen && current === undefined) {
            mockStore.buy.mockResolvedValue(chosen.buy)
            await fireEvent.press(screen.getByTestId('membership-buy-monthly'))
            said = {
              bought: "Thank you, you're subscribed.",
              cancelled: null,
              failed: "That didn't go through. Try again.",
            }[chosen.buy]
          } else {
            const found = 'restore' in chosen && chosen.restore
            mockStore.restore.mockResolvedValue(found ? ['pro'] : [])
            await fireEvent.press(screen.getByTestId('membership-restore'))
            said = found ? 'Your purchases are restored.' : 'The store found nothing to restore.'
          }
          if (said) await waitFor(() => expect(screen.getByText(said)).toBeTruthy())
          else await waitFor(() => expect(mockStore.buy).toHaveBeenCalled())
          expect(mockUnlock.mock.calls.length > 0).toBe(
            said === "Thank you, you're subscribed." || said === 'Your purchases are restored.'
          )
          await view.unmount()
        }
      ),
      // Every answer of the store, and a subscription of each kind, whatever the seed draws.
      {
        examples: [
          [undefined, true, { buy: 'bought' }],
          [undefined, true, { buy: 'cancelled' }],
          [undefined, true, { buy: 'failed' }],
          [undefined, true, { restore: true }],
          [undefined, false, { restore: false }],
          [
            {
              id: 's',
              product: 'pro',
              period: '',
              store: 'STRIPE',
              renews: false,
              in_trial: true,
              billing_issue: true,
              expires_at: null,
            },
            true,
            { restore: false },
          ],
          [
            {
              id: 's',
              product: 'plus',
              period: 'yearly',
              store: 'APP_STORE',
              renews: true,
              in_trial: false,
              billing_issue: false,
              expires_at: '2031-01-01T00:00:00Z',
            },
            true,
            { buy: 'bought' },
          ],
        ],
      }
    )
  })

  it('shows nothing it hears after the screen has gone, whether opening or awaiting the backend', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('opening', 'unlocking'), async (leaving) => {
        jest.clearAllMocks()
        const answer = deferred()
        mockStore.configure.mockResolvedValue(true)
        mockStore.offers.mockResolvedValue(OFFERS)
        mockStore.buy.mockResolvedValue('bought')
        if (leaving === 'opening') {
          mockSubscriptions.mockReturnValue(answer.promise.then(() => ({ data: { results: [] } })))
          mockSession.mockReturnValueOnce(answer.promise.then(() => SIGNED_IN))
          const view = await render(<Membership />)
          await view.unmount()
          answer.resolve()
          await waitFor(() => expect(mockStore.offers).toHaveBeenCalled())
          return
        }
        mockSubscriptions.mockResolvedValue({ data: { results: [] } })
        mockUnlock.mockReturnValueOnce(answer.promise.then(() => ({ features: [], confirmed: false })))
        const view = await render(<Membership />)
        await waitFor(() => expect(screen.getByTestId('membership-buy-monthly')).toBeTruthy())
        // Not awaited: the press settles only once the unlock does, and that waits for the screen to go.
        const pressing = fireEvent.press(screen.getByTestId('membership-buy-monthly'))
        await waitFor(() => expect(mockUnlock).toHaveBeenCalled())
        await view.unmount()
        answer.resolve()
        await pressing
        expect(mockSubscriptions).toHaveBeenCalledTimes(2)
      })
    )
  })

  it('asks the store once for two taps that land together, whichever buttons and whatever it answers', async () => {
    const button = fc.constantFrom('membership-buy-monthly', 'membership-buy-yearly', 'membership-restore')
    await fc.assert(
      fc.asyncProperty(button, button, fc.constantFrom('bought', 'cancelled', 'failed'), async (one, two, answer) => {
        jest.clearAllMocks()
        mockSubscriptions.mockResolvedValue({ data: { results: [] } })
        mockStore.configure.mockResolvedValue(true)
        mockStore.offers.mockResolvedValue(OFFERS)
        mockStore.buy.mockResolvedValue(answer)
        mockStore.restore.mockResolvedValue(answer === 'bought' ? ['pro'] : [])
        const view = await render(<Membership />)
        await waitFor(() => expect(screen.getByTestId('membership')).toBeTruthy())

        // Both taps in one act, so React re-renders nothing between them, as with two quick taps.
        await act(async () => {
          for (const testID of [one, two]) screen.getByTestId(testID).props.onClick({ nativeEvent: {} })
        })
        await waitFor(() =>
          expect(screen.getByTestId('membership-restore').props.accessibilityState).toEqual(
            expect.objectContaining({ disabled: false })
          )
        )

        expect(mockStore.buy.mock.calls.length + mockStore.restore.mock.calls.length).toBe(1)
        await view.unmount()
      })
    )
  })
})
