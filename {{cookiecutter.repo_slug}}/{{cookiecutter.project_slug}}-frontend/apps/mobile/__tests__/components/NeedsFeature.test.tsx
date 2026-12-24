import { NeedsFeature } from '@/components/NeedsFeature'

import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'

const mockFeatures = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ features: () => mockFeatures() }) }))
const mockPush = jest.fn()
// Focused as it is shown, and again whenever a test says the screen was come back to.
let mockComeBack: () => void = () => undefined
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: (effect: () => void) => {
    mockComeBack = effect
    jest.requireActual('react').useEffect(effect, [effect])
  },
}))

const holding = (...held: string[]) => ({
  data: ['pro', 'extra'].map((name) => ({ name, held: held.includes(name) })),
})
const opened = (paywall?: React.ReactNode) =>
  render(
    <NeedsFeature feature="pro" paywall={paywall}>
      <Text testID="inside">Inside</Text>
    </NeedsFeature>
  )

describe('NeedsFeature', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'true'
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_BILLING_ENABLED
  })

  it('shows what is inside to whoever holds the feature, and nothing before it knows', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockFeatures.mockReturnValue(new Promise((settle) => (answer = settle)))
    await opened()
    expect(screen.toJSON()).toBeNull()

    await act(async () => answer(holding('pro')))

    expect(screen.getByTestId('inside')).toBeTruthy()
    expect(screen.queryByTestId('paywall-heading')).toBeNull()
  })

  it('shows the paywall to whoever holds another feature, with the way to the plans', async () => {
    mockFeatures.mockResolvedValue(holding('extra'))
    await opened()

    expect(screen.queryByTestId('inside')).toBeNull()
    expect(screen.getByTestId('paywall-heading').props.children).toBe('This needs a subscription')
    expect(screen.getByTestId('paywall-text').props.children).toBe('Subscribe to open it. You can cancel at any time.')
    expect(screen.getByTestId('paywall-plans-label').props.children).toBe('See the plans')
    await fireEvent.press(screen.getByTestId('paywall-plans'))
    expect(mockPush).toHaveBeenCalledWith('/profile/membership')
  })

  it('offers no plans where nothing is sold', async () => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'false'
    mockFeatures.mockResolvedValue(holding())
    await opened()

    expect(screen.getByTestId('paywall-text').props.children).toBe("Your account doesn't have it.")
    expect(screen.queryByTestId('paywall-plans')).toBeNull()
  })

  it("shows a project's own paywall in place of the plain one", async () => {
    mockFeatures.mockResolvedValue(holding())
    await opened(<Text testID="mine">Mine</Text>)

    expect(screen.getByTestId('mine')).toBeTruthy()
    expect(screen.queryByTestId('paywall-heading')).toBeNull()
  })

  it('opens once the feature is there when the screen is come back to, as from buying it', async () => {
    mockFeatures.mockResolvedValue(holding())
    await opened()
    mockFeatures.mockResolvedValue(holding('pro'))

    await act(async () => mockComeBack())

    expect(screen.getByTestId('inside')).toBeTruthy()
  })

  it('says it could not be checked rather than asking somebody offline to pay, and tries again', async () => {
    mockFeatures.mockResolvedValue({ data: undefined })
    await opened()

    expect(screen.getByTestId('needs-feature-unknown').props.children).toBe(
      "We couldn't check your plan. Check your connection."
    )
    expect(screen.getByTestId('needs-feature-retry-label').props.children).toBe('Try again')
    expect(screen.queryByTestId('paywall-heading')).toBeNull()
    mockFeatures.mockResolvedValue(holding('pro'))
    await fireEvent.press(screen.getByTestId('needs-feature-retry'))
    expect(screen.getByTestId('inside')).toBeTruthy()
  })

  it('asks again about another feature', async () => {
    mockFeatures.mockResolvedValue(holding('extra'))
    const view = await opened()

    await view.rerender(
      <NeedsFeature feature="extra">
        <Text testID="inside">Inside</Text>
      </NeedsFeature>
    )
    await act(async () => undefined)

    expect(screen.getByTestId('inside')).toBeTruthy()
  })

  it('keeps what is open while offline', async () => {
    mockFeatures.mockResolvedValue(holding('pro'))
    await opened()
    mockFeatures.mockResolvedValue({ data: undefined })

    await act(async () => mockComeBack())

    expect(screen.getByTestId('inside')).toBeTruthy()
  })
})
