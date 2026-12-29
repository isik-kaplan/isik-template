import Membership from '@/app/(authenticated)/profile/membership'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockSubscriptions = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ subscriptions: () => mockSubscriptions() }) }))
const mockSession = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ session: () => mockSession() }) }))
const mockStore = { configure: jest.fn(), offers: jest.fn(), buy: jest.fn(), restore: jest.fn(), manage: jest.fn() }
const mockUnlock = jest.fn()
jest.mock('@/lib/purchases', () => ({
  // Read when first used: the screen's import runs before this file's constants are set.
  get store() {
    return mockStore
  },
  unlock: (...args: unknown[]) => mockUnlock(...args),
  soldElsewhere: (soldBy: string) => (soldBy === 'PLAY_STORE' ? 'membershipInPlayStore' : null),
}))

const MONTHLY = { period: 'monthly', price: '$5', amount: 5, perMonth: null, pack: {} }
const YEARLY = { period: 'yearly', price: '$50', amount: 50, perMonth: '$4.17', pack: {} }
const SUBSCRIBED = {
  id: 's',
  product: 'pro',
  period: 'monthly',
  store: 'APP_STORE',
  renews: true,
  in_trial: false,
  billing_issue: false,
  expires_at: '2031-01-01T00:00:00Z',
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => (resolve = settle))
  return { promise, resolve }
}

async function opened({ subscriptions = [] as object[], selling = true, user = 7 as number | null } = {}) {
  mockSubscriptions.mockResolvedValue({ data: { results: subscriptions } })
  mockSession.mockResolvedValue({ data: user === null ? undefined : { data: { user: { id: user } } } })
  mockStore.configure.mockResolvedValue(selling)
  mockStore.offers.mockResolvedValue([MONTHLY, YEARLY])
  const view = await render(<Membership />)
  await waitFor(() => expect(screen.getByTestId('membership')).toBeTruthy())
  return view
}

describe('Membership', () => {
  beforeEach(() => jest.clearAllMocks())

  it('waits for the backend and the store before showing anything', async () => {
    mockSubscriptions.mockReturnValue(new Promise(() => {}))
    mockSession.mockReturnValue(new Promise(() => {}))
    await render(<Membership />)

    expect(screen.getByTestId('membership-loading')).toBeTruthy()
  })

  it('shows nothing it hears after the screen has gone', async () => {
    const subscriptions = deferred<unknown>()
    const session = deferred<unknown>()
    mockSubscriptions.mockReturnValue(subscriptions.promise)
    mockSession.mockReturnValue(session.promise)
    mockStore.configure.mockResolvedValue(true)
    mockStore.offers.mockResolvedValue([])
    const view = await render(<Membership />)
    await view.unmount()

    subscriptions.resolve({ data: { results: [] } })
    session.resolve({ data: { data: { user: { id: 7 } } } })
    await waitFor(() => expect(mockStore.offers).toHaveBeenCalled())
  })

  it('signs the store in as them, and offers its plans to somebody subscribing to nothing', async () => {
    await opened()

    expect(mockStore.configure).toHaveBeenCalledWith('7')
    expect(screen.getByText("You don't subscribe to anything.")).toBeTruthy()
    expect(screen.getByText('Subscribe monthly, $5')).toBeTruthy()
    expect(screen.getByText('Subscribe yearly, $50')).toBeTruthy()
    expect(screen.getByText('Membership')).toBeTruthy()
    expect(screen.getByText('Restore purchases')).toBeTruthy()
    expect(screen.queryByTestId('membership-manage')).toBeNull()
  })

  it('says a build without the store sells nothing, and asks the store nothing more', async () => {
    await opened({ selling: false })

    expect(screen.getByText("This build doesn't sell subscriptions.")).toBeTruthy()
    expect(screen.queryByTestId('membership-restore')).toBeNull()
    expect(mockStore.offers).not.toHaveBeenCalled()
  })

  it('asks the store nothing without somebody signed in', async () => {
    await opened({ user: null })

    expect(mockStore.configure).not.toHaveBeenCalled()
    expect(screen.getByTestId('membership-not-sold')).toBeTruthy()
  })

  it('shows what they subscribe to, until when, and sends them to the store to manage it', async () => {
    await opened({ subscriptions: [SUBSCRIBED] })

    expect(screen.getByText('You subscribe to pro.')).toBeTruthy()
    expect(screen.getByText(`It renews on ${new Date(SUBSCRIBED.expires_at).toLocaleDateString()}.`)).toBeTruthy()
    expect(screen.queryByTestId('membership-buy-monthly')).toBeNull()
    expect(screen.queryByTestId('membership-billing-issue')).toBeNull()
    await fireEvent.press(screen.getByText('Manage in the store'))
    expect(mockStore.manage).toHaveBeenCalled()
    expect(screen.queryByTestId('membership-manage-elsewhere')).toBeNull()
  })

  it('says where a plan of another store is managed, instead of opening this one', async () => {
    await opened({ subscriptions: [{ ...SUBSCRIBED, store: 'PLAY_STORE' }] })

    expect(screen.getByText('You bought it on Google Play, so change or cancel it there.')).toBeTruthy()
    expect(screen.queryByTestId('membership-manage')).toBeNull()
  })

  it('says a trial is a trial, one ending will not renew, and a failed charge needs fixing', async () => {
    await opened({ subscriptions: [{ ...SUBSCRIBED, in_trial: true, renews: false, billing_issue: true }] })

    expect(screen.getByText("You're on a free trial.")).toBeTruthy()
    expect(screen.getByTestId('membership-current-until').props.children).toMatch(/^It ends on .* and won't renew\.$/)
    expect(
      screen.getByText("The store couldn't charge you. Update your payment details in the store to keep it.")
    ).toBeTruthy()
  })

  it('says nothing of an end the store never gave', async () => {
    await opened({ subscriptions: [{ ...SUBSCRIBED, expires_at: null }] })

    expect(screen.queryByTestId('membership-current-until')).toBeNull()
  })

  it('waits for the backend after buying, then shows the subscription and thanks them', async () => {
    await opened()
    mockStore.buy.mockResolvedValue('bought')
    mockUnlock.mockResolvedValue({ features: [], confirmed: true })
    mockSubscriptions.mockResolvedValue({ data: { results: [SUBSCRIBED] } })

    await fireEvent.press(screen.getByTestId('membership-buy-yearly'))

    await waitFor(() => expect(screen.getByText("Thank you, you're subscribed.")).toBeTruthy())
    expect(mockStore.buy).toHaveBeenCalledWith(YEARLY)
    expect(mockUnlock).toHaveBeenCalled()
    expect(screen.getByText('You subscribe to pro.')).toBeTruthy()
  })

  it('waits for both the backend and the store, whichever answers last', async () => {
    const held = deferred<unknown>()
    mockSubscriptions.mockReturnValue(held.promise)
    mockSession.mockResolvedValue({ data: { data: { user: { id: 7 } } } })
    mockStore.configure.mockResolvedValue(false)
    const first = await render(<Membership />)
    await waitFor(() => expect(mockStore.configure).toHaveBeenCalled())
    expect(screen.getByTestId('membership-loading')).toBeTruthy()
    await first.unmount()

    mockSubscriptions.mockResolvedValue({ data: { results: [] } })
    mockSession.mockReturnValue(new Promise(() => {}))
    await render(<Membership />)
    await waitFor(() => expect(mockSubscriptions).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('membership-loading')).toBeTruthy()
  })

  it('holds every button while the store is busy, and forgets what it said before', async () => {
    await opened()
    mockStore.buy.mockResolvedValue('failed')
    await fireEvent.press(screen.getByTestId('membership-buy-monthly'))
    await waitFor(() => expect(screen.getByTestId('membership-failed')).toBeTruthy())

    const restoring = deferred<string[]>()
    mockStore.restore.mockReturnValue(restoring.promise)
    // Not awaited: the press settles only with the store.
    const pressing = fireEvent.press(screen.getByTestId('membership-restore'))
    await waitFor(() => expect(screen.queryByTestId('membership-failed')).toBeNull())
    for (const id of ['membership-restore', 'membership-buy-monthly', 'membership-buy-yearly'])
      expect(screen.getByTestId(id).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))

    restoring.resolve([])
    await pressing
    await waitFor(() =>
      expect(screen.getByTestId('membership-restore').props.accessibilityState).toEqual(
        expect.objectContaining({ disabled: false })
      )
    )
  })

  it('clears what it said and holds the buttons when buying too', async () => {
    await opened()
    mockStore.restore.mockResolvedValue([])
    await fireEvent.press(screen.getByTestId('membership-restore'))
    await waitFor(() => expect(screen.getByTestId('membership-said')).toBeTruthy())

    const buying = deferred<string>()
    mockStore.buy.mockReturnValue(buying.promise)
    const pressing = fireEvent.press(screen.getByTestId('membership-buy-yearly'))
    await waitFor(() => expect(screen.queryByTestId('membership-said')).toBeNull())
    expect(screen.getByTestId('membership-restore').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true })
    )

    buying.resolve('cancelled')
    await pressing
  })

  it('says nothing to a screen they left while the backend was awaited', async () => {
    const unlocked = deferred<unknown>()
    mockUnlock.mockReturnValue(unlocked.promise)
    mockStore.buy.mockResolvedValue('bought')
    const view = await opened()
    // Not awaited: the press settles only once the unlock does, and that waits for the screen to go.
    const pressing = fireEvent.press(screen.getByTestId('membership-buy-monthly'))
    await waitFor(() => expect(mockUnlock).toHaveBeenCalled())
    await view.unmount()

    unlocked.resolve({ features: [], confirmed: false })
    await pressing
    expect(mockSubscriptions).toHaveBeenCalledTimes(2)
  })

  it('says nothing when they back out, and says so when the store fails', async () => {
    await opened()
    mockStore.buy.mockResolvedValue('cancelled')
    await fireEvent.press(screen.getByTestId('membership-buy-monthly'))
    await waitFor(() =>
      expect(screen.getByTestId('membership-buy-monthly').props.accessibilityState).toEqual(
        expect.objectContaining({ disabled: false })
      )
    )
    expect(screen.queryByTestId('membership-said')).toBeNull()
    expect(screen.queryByTestId('membership-failed')).toBeNull()

    mockStore.buy.mockResolvedValue('failed')
    await fireEvent.press(screen.getByTestId('membership-buy-monthly'))
    await waitFor(() => expect(screen.getByText("That didn't go through. Try again.")).toBeTruthy())
    expect(mockUnlock).not.toHaveBeenCalled()
  })

  it('asks the store once however fast the second tap comes', async () => {
    await opened()
    const buying = deferred<string>()
    mockStore.buy.mockReturnValue(buying.promise)

    // Both taps in one act, so React re-renders nothing between them, as with two quick taps.
    await act(async () => {
      for (const testID of ['membership-buy-monthly', 'membership-restore'])
        screen.getByTestId(testID).props.onClick({ nativeEvent: {} })
      buying.resolve('cancelled')
    })

    expect(mockStore.buy).toHaveBeenCalledTimes(1)
    expect(mockStore.restore).not.toHaveBeenCalled()
  })

  it('restores what the store finds, and says when it finds nothing', async () => {
    await opened()
    mockStore.restore.mockResolvedValue([])
    await fireEvent.press(screen.getByTestId('membership-restore'))
    await waitFor(() => expect(screen.getByText('The store found nothing to restore.')).toBeTruthy())
    expect(mockUnlock).not.toHaveBeenCalled()

    mockStore.restore.mockResolvedValue(['pro'])
    mockUnlock.mockResolvedValue({ features: ['pro'], confirmed: true })
    await fireEvent.press(screen.getByTestId('membership-restore'))
    await waitFor(() => expect(screen.getByText('Your purchases are restored.')).toBeTruthy())
    expect(mockUnlock).toHaveBeenCalled()
  })

  it('takes a missing answer from the backend as no subscription', async () => {
    mockSubscriptions.mockResolvedValue({ data: undefined })
    mockSession.mockResolvedValue({ data: { data: { user: { id: 7 } } } })
    mockStore.configure.mockResolvedValue(false)
    await render(<Membership />)

    await waitFor(() => expect(screen.getByTestId('membership-none')).toBeTruthy())
  })
})
