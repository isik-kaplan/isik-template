import Home from '@/app/(authenticated)/home'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockSession = jest.fn()
const mockLogout = jest.fn()
jest.mock('@/lib/session', () => ({
  SECOND_FACTOR_ROUTE: '/profile/two-factor',
  getAuthApi: () => ({ session: () => mockSession(), logout: () => mockLogout() }),
}))

const mockTryAgain = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ tryMyEmailAgain: (key: string) => mockTryAgain(key) }) }))

const mockSecondFactor = jest.fn()
jest.mock('@/lib/secondFactor', () => ({
  ...jest.requireActual('@/lib/secondFactor'),
  useSecondFactor: () => mockSecondFactor(),
}))

{%- if cookiecutter.offline != "excluded" %}
const mockForgetCopy = jest.fn()
const mockMaySignOut = jest.fn()
const mockCopy = jest.fn()
jest.mock('@/lib/offline', () => ({
  forgetCopy: () => mockForgetCopy(),
  maySignOut: () => mockMaySignOut(),
  useDeviceCopy: () => mockCopy(),
}))
{%- endif %}
const mockForgetPush = jest.fn()
jest.mock('@/lib/push', () => ({ forgetPush: () => mockForgetPush() }))

const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
}))

describe('Home', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockForgetPush.mockResolvedValue(undefined)
{%- if cookiecutter.offline != "excluded" %}
    mockForgetCopy.mockResolvedValue(undefined)
    mockMaySignOut.mockResolvedValue(true)
    mockCopy.mockReturnValue(null)
{%- endif %}
    mockSecondFactor.mockReturnValue(undefined)
  })

  it("shows the logged-in user's email once the session loads", async () => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'jane@test.test' } } } })
    await render(<Home />)
    await waitFor(() => expect(screen.getByText("You're logged in as jane@test.test")).toBeTruthy())
  })

  it('shows a plain heading when the session has no email yet', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    await waitFor(() => expect(mockSession).toHaveBeenCalled())
    expect(screen.getByText("You're logged in")).toBeTruthy()
  })

  it('does not update state after unmount', async () => {
    // An unguarded setState after unmount changes nothing visible; only React's warning shows it.
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    let resolveSession: (value: unknown) => void = () => undefined
    mockSession.mockReturnValue(new Promise((resolve) => (resolveSession = resolve)))
    const { unmount } = await render(<Home />)
    await unmount()
    resolveSession({ data: { data: { user: { email: 'jane@test.test' } } } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByText("You're logged in as jane@test.test")).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('says from when a birth date is needed, and leads to giving it', async () => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'j@test.test', age_due: '2027-01-15' } } } })
    await render(<Home />)
    await waitFor(() =>
      expect(screen.getByTestId('home-age-notice').props.children).toBe(
        "From January 15, 2027 you'll need to give your date of birth to use your account."
      )
    )
    expect(screen.getByText('Give it now')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('home-age-link'))
    expect(mockPush).toHaveBeenCalledWith('/age')
  })

  it.each([undefined, 'now'])('says nothing of it with %s owed: the question itself is up by then', async (age_due) => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'jane@test.test', age_due } } } })
    await render(<Home />)
    await waitFor(() => expect(screen.getByText("You're logged in as jane@test.test")).toBeTruthy())
    expect(screen.queryByTestId('home-age-notice')).toBeNull()
  })

  it('says mail to their address comes back, leads to changing it, and tries it again when they say it is right', async () => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'j@test.test', email_refused: true } } } })
    mockTryAgain.mockResolvedValueOnce({ response: { ok: false } }).mockRejectedValueOnce(new TypeError('offline'))
    mockTryAgain.mockResolvedValue({ response: { ok: true } })
    await render(<Home />)
    await waitFor(() =>
      expect(screen.getByTestId('home-email-notice').props.children).toBe(
        'Mail to j@test.test comes back, so we stopped sending notices there.'
      )
    )
    await fireEvent.press(screen.getByText('Change it'))
    expect(mockPush).toHaveBeenCalledWith('/profile/emails')
    expect(screen.queryByTestId('home-email-error')).toBeNull()

    for (const _failing of ['refused', 'unreachable']) {
      await fireEvent.press(screen.getByText("It's correct, try again"))
      await waitFor(() => expect(screen.getByText('Could not do that. Try again.')).toBeTruthy())
    }
    await fireEvent.press(screen.getByTestId('home-email-again'))
    await waitFor(() => expect(screen.queryByTestId('home-email-notice')).toBeNull())
    expect(screen.getByText("You're logged in as j@test.test")).toBeTruthy()
    // One key across the tries, so a retry repeats nothing.
    expect(new Set(mockTryAgain.mock.calls.map(([key]) => key)).size).toBe(1)
    expect(mockTryAgain.mock.calls[0][0]).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('says nothing of an address mail arrives at', async () => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'jane@test.test' } } } })
    await render(<Home />)
    await waitFor(() => expect(screen.getByText("You're logged in as jane@test.test")).toBeTruthy())
    expect(screen.queryByTestId('home-email-notice')).toBeNull()
  })

  it('styles the container', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    expect(screen.getByTestId('home-container').props.contentContainerStyle).toEqual(look.screen())
  })

  it('styles the heading', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    expect(screen.getByTestId('home-heading').props.style).toEqual(look.heading(LIGHT))
  })

  it('styles the logout button and its label', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    expect(screen.getByTestId('logout-button').props.style).toEqual(look.button(LIGHT))
    expect(screen.getByTestId('logout-button-label').props.style).toEqual(look.buttonLabel(LIGHT))
  })

  it('logs out and navigates back to login', async () => {
    mockSession.mockResolvedValue({ data: { data: { user: { email: 'jane@test.test' } } } })
    mockLogout.mockResolvedValue(undefined)
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('logout-button'))
    await waitFor(() => expect(mockLogout).toHaveBeenCalled())
    expect(mockReplace).toHaveBeenCalledWith('/login')
  })

  it('forgets this phone for pushes before logging out, while still signed in', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    const order: string[] = []
    mockForgetPush.mockImplementation(async () => order.push('forget'))
    mockLogout.mockImplementation(async () => order.push('logout'))
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('logout-button'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(order).toEqual(['forget', 'logout'])
  })

  it('logs out even when the phone could not be forgotten', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    mockForgetPush.mockRejectedValue(new Error('offline'))
    mockLogout.mockResolvedValue(undefined)
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('logout-button'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockLogout).toHaveBeenCalled()
  })

  it('navigates to the notifications', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('notifications-link'))
    expect(mockPush).toHaveBeenCalledWith('/notifications')
    expect(screen.getByTestId('notifications-link-label').props.children).toBe('Notifications')
  })

  it('navigates to the profile screen', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('profile-link'))
    expect(mockPush).toHaveBeenCalledWith('/profile')
  })

  it('shows the profile and logout button labels', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    await render(<Home />)
    expect(screen.getByTestId('profile-link-label').props.children).toBe('Profile')
    expect(screen.getByTestId('logout-button-label').props.children).toBe('Log out')
  })
{%- if cookiecutter.offline != "excluded" %}

  it('stays signed in when they would rather keep what waits on this phone', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    mockMaySignOut.mockResolvedValue(false)
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('logout-button'))
    expect(mockForgetPush).not.toHaveBeenCalled()
    expect(mockLogout).not.toHaveBeenCalled()
    expect(mockForgetCopy).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('leaves for the login even when the copy could not be deleted', async () => {
    mockSession.mockResolvedValue({ data: undefined })
    mockForgetCopy.mockRejectedValue(new Error('locked'))
    await render(<Home />)
    await fireEvent.press(screen.getByTestId('logout-button'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockForgetCopy).toHaveBeenCalledTimes(1)
  })

  it.each([
    [0, 0, false],
    [1, 0, true],
    [0, 1, true],
  ])('leads to what needs them, with %s to choose between and %s refused: %s', async (conflicts, dead, leads) => {
    mockSession.mockResolvedValue({ data: undefined })
    const status = { conflicts, dead, pending: 5 }
    mockCopy.mockReturnValue({ status: () => status, subscribeStatus: () => () => undefined })
    await render(<Home />)
    expect(screen.queryByText('Some changes you made need you') !== null).toBe(leads)
    if (!leads) return
    await fireEvent.press(screen.getByTestId('home-offline-link'))
    expect(mockPush).toHaveBeenCalledWith('/profile/offline')
  })
{%- endif %}
})

describe('Home and two-factor', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSession.mockResolvedValue({ data: undefined })
    // clearAllMocks keeps a return value, so the last test's answer would carry over.
    mockSecondFactor.mockReturnValue(undefined)
  })

  it('warns ahead of the day two-factor becomes required, and links to setting it up', async () => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: '2027-06-01', reason: 'policy', has: false })
    await render(<Home />)
    expect(screen.getByTestId('home-two-factor-notice').props.children).toBe(
      'Two-factor authentication will be required for your account from June 1, 2027.'
    )
    await fireEvent.press(screen.getByTestId('home-two-factor-link'))
    expect(mockPush).toHaveBeenCalledWith('/profile/two-factor')
    expect(screen.getByText('Set up two-factor authentication')).toBeTruthy()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('sends someone who must have it now straight to setting it up', async () => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason: 'setting', has: false })
    await render(<Home />)
    expect(mockReplace).toHaveBeenCalledWith('/profile/two-factor')
    expect(screen.queryByTestId('home-two-factor-notice')).toBeNull()
  })

  it('sends them once users/me answers, not only at the first render', async () => {
    const { rerender } = await render(<Home />)
    expect(mockReplace).not.toHaveBeenCalled()
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason: 'policy', has: false })
    await rerender(<Home />)
    expect(mockReplace).toHaveBeenCalledWith('/profile/two-factor')
  })

  it.each([
    ['not required', { required: false, required_from: null, reason: null, has: false }],
    ['already set up', { required: true, required_from: null, reason: 'policy', has: true }],
  ])('neither warns nor sends anyone %s', async (_, secondFactor) => {
    mockSecondFactor.mockReturnValue(secondFactor)
    await render(<Home />)
    expect(screen.queryByTestId('home-two-factor-notice')).toBeNull()
    expect(screen.queryByTestId('home-two-factor-link')).toBeNull()
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
