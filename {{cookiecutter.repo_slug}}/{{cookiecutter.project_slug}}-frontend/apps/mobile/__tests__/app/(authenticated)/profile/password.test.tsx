import ProfilePassword from '@/app/(authenticated)/profile/password'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockChangePassword = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({ changePassword: (...args: unknown[]) => mockChangePassword(...args) }),
}))

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return { Redirect: ({ href }: { href: string }) => <Text testID="redirect">{href}</Text> }
})

describe('ProfilePassword', () => {
  beforeEach(() => jest.clearAllMocks())

  it('starts with empty password fields', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('current-password-input').props.value).toBe('')
    expect(screen.getByTestId('new-password-input').props.value).toBe('')
    expect(screen.getByTestId('new-password-again-input').props.value).toBe('')
  })

  it('shows the heading and input placeholders', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('profile-password-heading').props.children).toBe('Change password')
    expect(screen.getByTestId('current-password-input').props.placeholder).toBe('Current password')
    expect(screen.getByTestId('new-password-input').props.placeholder).toBe('New password')
    expect(screen.getByTestId('new-password-again-input').props.placeholder).toBe('New password again')
  })

  it('shows the idle "Save" label before any submission', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('profile-password-submit-label').props.children).toBe('Save')
  })

  it('shows no success message before any submission', async () => {
    await render(<ProfilePassword />)
    expect(screen.queryByTestId('profile-password-success')).toBeNull()
  })

  it('changes the password and shows a success message, clearing the fields', async () => {
    mockChangePassword.mockResolvedValue({ data: {}, error: undefined })
    await render(<ProfilePassword />)
    await fireEvent.changeText(screen.getByTestId('current-password-input'), 'old-pw')
    await fireEvent.changeText(screen.getByTestId('new-password-input'), 'new-pw-12345')
    await fireEvent.changeText(screen.getByTestId('new-password-again-input'), 'new-pw-12345')
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-success')).toBeTruthy())
    expect(mockChangePassword).toHaveBeenCalledWith({ current_password: 'old-pw', new_password: 'new-pw-12345' })
    expect(screen.getByTestId('current-password-input').props.value).toBe('')
    expect(screen.getByTestId('new-password-input').props.value).toBe('')
    expect(screen.getByTestId('new-password-again-input').props.value).toBe('')
    expect(screen.getByTestId('profile-password-success').props.children).toBe('Password changed.')
  })

  it('falls back to a generic error message when errors is an empty array', async () => {
    mockChangePassword.mockResolvedValue({ data: undefined, error: { errors: [] } })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-error')).toBeTruthy())
    expect(screen.getByTestId('profile-password-error').props.children).toContain('Could not change the password')
  })

  it('shows the server error message when the change fails with one', async () => {
    mockChangePassword.mockResolvedValue({
      data: undefined,
      error: { errors: [{ code: 'incorrect_password', param: 'current_password', message: 'Incorrect password.' }] },
    })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-error')).toBeTruthy())
    expect(screen.getByTestId('profile-password-error').props.children).toBe('Incorrect password.')
    expect(screen.queryByTestId('profile-password-success')).toBeNull()
  })

  it('clears a previous error and success message as soon as a new submission starts', async () => {
    mockChangePassword.mockResolvedValueOnce({
      data: undefined,
      error: { errors: [{ code: 'incorrect_password', message: 'Incorrect password.' }] },
    })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-error')).toBeTruthy())

    let resolveChange: (value: unknown) => void = () => undefined
    mockChangePassword.mockReturnValue(new Promise((resolve) => (resolveChange = resolve)))
    // Not awaited - see "shows a submitting state" below for why.
    fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.queryByTestId('profile-password-error')).toBeNull())
    resolveChange({ data: {}, error: undefined })
    await waitFor(() => expect(screen.getByTestId('profile-password-success')).toBeTruthy())
  })

  it('shows a submitting state while the request is in flight', async () => {
    let resolveChange: (value: unknown) => void = () => undefined
    mockChangePassword.mockReturnValue(new Promise((resolve) => (resolveChange = resolve)))
    await render(<ProfilePassword />)
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByText('Saving…')).toBeTruthy())
    resolveChange({ data: {}, error: undefined })
    await waitFor(() => expect(screen.getByTestId('profile-password-success')).toBeTruthy())
  })

  it('re-enables the submit button and resets its label after a failed submission', async () => {
    mockChangePassword.mockResolvedValue({ data: undefined, error: {} })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-error')).toBeTruthy())
    expect(screen.getByTestId('profile-password-submit').props.accessibilityState.disabled).toBe(false)
    expect(screen.getByTestId('profile-password-submit-label').props.children).toBe('Save')
  })

  it('styles the form container', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('profile-password-form').props.contentContainerStyle).toEqual(look.screen())
  })

  it('styles the heading', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('profile-password-heading').props.style).toEqual(look.heading(LIGHT))
  })

  it('styles the password inputs identically', async () => {
    await render(<ProfilePassword />)
    const expected = look.field(LIGHT)
    expect(screen.getByTestId('current-password-input').props.style).toEqual(expected)
    expect(screen.getByTestId('new-password-input').props.style).toEqual(expected)
  })

  it('styles the error message red', async () => {
    mockChangePassword.mockResolvedValue({ data: undefined, error: {} })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() => expect(screen.getByTestId('profile-password-error')).toBeTruthy())
    expect(screen.getByTestId('profile-password-error').props.style).toEqual(look.error(LIGHT))
  })

  it('styles the submit button and its label', async () => {
    await render(<ProfilePassword />)
    expect(screen.getByTestId('profile-password-submit').props.style).toEqual(look.button(LIGHT))
    expect(screen.getByTestId('profile-password-submit-label').props.style).toEqual(look.buttonLabel(LIGHT))
  })

  it('says to wait when refused for coming too often', async () => {
    mockChangePassword.mockResolvedValue({
      data: undefined,
      error: { status: 429 },
      response: new Response(null, { status: 429 }),
    })
    await render(<ProfilePassword />)
    await fireEvent.press(screen.getByTestId('profile-password-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('profile-password-error').props.children).toBe(
        'Too many requests. Wait a moment, then try again.'
      )
    )
  })

  it('sends nothing while the repeat differs, and says so', async () => {
    await render(<ProfilePassword />)
    await fireEvent.changeText(screen.getByTestId('new-password-input'), 'new-pw-12345')
    await fireEvent.changeText(screen.getByTestId('new-password-again-input'), 'new-pw-1234')
    await fireEvent.press(screen.getByTestId('profile-password-submit'))

    expect(mockChangePassword).not.toHaveBeenCalled()
    expect(screen.getByTestId('profile-password-error').props.children).toBe("The two passwords don't match.")
    expect(screen.getByTestId('new-password-again-input').props.secureTextEntry).toBe(true)
  })
})

{%- if cookiecutter.social_login != "excluded" %}

describe('ProfilePassword without passwords', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'true'
  })
  afterEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
  })

  it('sends anybody who reaches it back to the profile', async () => {
    await render(<ProfilePassword />)

    expect(screen.getByTestId('redirect').props.children).toBe('/profile')
    expect(screen.queryByTestId('profile-password-form')).toBeNull()
  })
})
{%- endif %}
