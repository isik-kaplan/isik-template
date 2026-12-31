import Signup from '@/app/signup'
import type { NameRequirement } from '@/lib/nameRequirement'
import type { Phone } from '@/lib/phoneOption'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

let mockRequirement: NameRequirement = 'username_with_optional_full'
jest.mock('@/lib/nameRequirement', () => ({
  ...jest.requireActual('@/lib/nameRequirement'),
  nameRequirement: () => mockRequirement,
}))

let mockPhone: Phone = 'none'
jest.mock('@/lib/phoneOption', () => ({
  get PHONE() {
    return mockPhone
  },
}))

const mockSignup = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ signup: (...args: unknown[]) => mockSignup(...args) }) }))
type Account = { minimum_age?: number; store_age_check?: boolean; store_age_regions?: string[] }
let mockAccount: Account = {}
jest.mock('@/lib/authConfig', () => ({ authConfig: async () => ({ data: { data: { account: mockAccount } } }) }))
const mockStoreSays = jest.fn()
jest.mock('@/lib/storeAge', () => ({ storeSays: (...args: unknown[]) => mockStoreSays(...args) }))
jest.mock('@/lib/push', () => ({ forgetPush: jest.fn() }))
jest.mock('@/lib/api', () => ({ getApi: jest.fn() }))
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined }))
let mockSignupOpen = true
jest.mock('@/lib/useSignupOpen', () => ({ useSignupOpen: () => mockSignupOpen }))
{%- if cookiecutter.invitations != "excluded" %}
const mockWentToAddressCode = jest.fn()
jest.mock('@/lib/useAddressCode', () => ({ wentToAddressCode: () => mockWentToAddressCode() }))
let mockInvited: { email: string; invited_by: string | null } | undefined
jest.mock('@/lib/useInvitedAs', () => ({ useInvitedAs: () => mockInvited }))
{%- endif %}

const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: { replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
    Link: ({ children, testID, href }: { children: unknown; testID?: string; href?: string }) => (
      <Text testID={testID} accessibilityHint={href}>
        {children}
      </Text>
    ),
  }
})

// Each requirement's names as the backend's NameRequirement offers them, in form order.
const OFFERED: [NameRequirement, string[]][] = [
  ['username_with_optional_full', ['username', 'first_name', 'last_name']],
  ['full_only', ['first_name', 'last_name']],
  ['full_and_username', ['first_name', 'last_name', 'username']],
  ['full_with_optional_username', ['first_name', 'last_name', 'username']],
  ['username_only', ['username']],
]
const TEST_IDS: Record<string, string> = {
  first_name: 'first-name-input',
  last_name: 'last-name-input',
  username: 'username-input',
}
const PLACEHOLDERS: Record<string, string> = { first_name: 'First name', last_name: 'Last name', username: 'Username' }
const VALUES: Record<string, string> = { first_name: 'Jane', last_name: 'Doe', username: 'jane' }
const inputOrder = () => screen.getAllByTestId(/-input$/).map((node) => node.props.testID)

describe('Signup', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequirement = 'username_with_optional_full'
    mockPhone = 'none'
  })

{%- if cookiecutter.invitations != "excluded" %}

  it('says whose invitation is being accepted, and signs up nobody but its address', async () => {
    mockInvited = { email: 'new@example.test', invited_by: 'Ada' }
    await render(<Signup />)
    mockInvited = undefined

    expect(screen.getByTestId('invited-as-notice').props.children).toContain("Ada's invitation")
    const input = screen.getByTestId('email-input')
    expect([input.props.value, input.props.editable]).toEqual(['new@example.test', false])
  })

  it('leaves the address to whoever comes without an invitation', async () => {
    await render(<Signup />)

    expect(screen.queryByTestId('invited-as-notice')).toBeNull()
    expect(screen.getByTestId('email-input').props.editable).toBe(true)
  })
{%- endif %}

  it('says signups are closed instead of offering the form, and leads back to login', async () => {
    mockSignupOpen = false
    try {
      await render(<Signup />)
      expect(screen.queryByTestId('signup-form')).toBeNull()
      expect(screen.getByTestId('signup-heading').props.children).toBe('Sign up')
      expect(screen.getByTestId('signup-closed-message').props.children).toBe(
        "New accounts can't be made here right now."
      )
      expect(screen.getByTestId('login-link').props.accessibilityHint).toBe('/login')
      expect(screen.getByText('Back to log in')).toBeTruthy()
    } finally {
      mockSignupOpen = true
    }
  })

  it('navigates to the authenticated home on a successful signup', async () => {
    mockSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
    await render(<Signup />)
    await fireEvent.changeText(screen.getByTestId('username-input'), 'jane')
    await fireEvent.changeText(screen.getByTestId('email-input'), 'jane@test.test')
    await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
    expect(mockSignup).toHaveBeenCalledWith({
      username: 'jane',
      first_name: '',
      last_name: '',
      email: 'jane@test.test',
      password: 'correct-horse',
    })
  })

{% if cookiecutter.legal_documents != "excluded" %}  it('says signing up, by either route, is agreeing to the legal documents', async () => {
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'http://auth.example.test'
    await render(<Signup />)
    expect(screen.getByTestId('legal-consent-notice')).toBeTruthy()
    expect(screen.getByTestId('legal-link-terms-of-service')).toBeTruthy()
  })

{% endif %}  it('starts with empty username, email and password fields', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('username-input').props.value).toBe('')
    expect(screen.getByTestId('email-input').props.value).toBe('')
    expect(screen.getByTestId('password-input').props.value).toBe('')
  })

  it('shows the heading and input placeholders', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('signup-heading').props.children).toBe('Sign up')
    expect(screen.getByTestId('username-input').props.placeholder).toBe('Username')
    expect(screen.getByTestId('email-input').props.placeholder).toBe('Email')
    expect(screen.getByTestId('password-input').props.placeholder).toBe('Password')
  })

  it('shows the idle "Sign up" label before any submission', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('signup-submit-label').props.children).toBe('Sign up')
  })

  it('falls back to a generic error message when errors is an empty array', async () => {
    mockSignup.mockResolvedValue({ data: undefined, error: { errors: [] } })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())
    expect(screen.getByTestId('signup-error').props.children).toContain('Could not sign up')
  })

  it('clears a previous error message as soon as a new submission starts', async () => {
    mockSignup.mockResolvedValueOnce({
      data: undefined,
      error: { errors: [{ code: 'email_taken', param: 'email', message: 'That email is already in use.' }] },
    })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())

    let resolveSignup: (value: unknown) => void = () => undefined
    mockSignup.mockReturnValue(new Promise((resolve) => (resolveSignup = resolve)))
    // Not awaited - see "shows a submitting state" below for why.
    fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.queryByTestId('signup-error')).toBeNull())
    resolveSignup({ data: { meta: { is_authenticated: true } }, error: undefined })
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  })

  it('re-enables the submit button and resets its label after a failed submission', async () => {
    mockSignup.mockResolvedValue({ data: undefined, error: {} })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())
    expect(screen.getByTestId('signup-submit').props.accessibilityState.disabled).toBe(false)
    expect(screen.getByTestId('signup-submit-label').props.children).toBe('Sign up')
  })

  it('shows the server error message when signup fails with one', async () => {
    mockSignup.mockResolvedValue({
      data: undefined,
      error: { errors: [{ code: 'email_taken', param: 'email', message: 'That email is already in use.' }] },
    })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())
    expect(screen.getByTestId('signup-error').props.children).toBe('That email is already in use.')
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('falls back to a generic error message when the response carries none', async () => {
    mockSignup.mockResolvedValue({ data: undefined, error: {} })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())
    expect(screen.getByTestId('signup-error').props.children).toContain('Could not sign up')
  })

  it('shows a submitting state while the request is in flight', async () => {
    let resolveSignup: (value: unknown) => void = () => undefined
    mockSignup.mockReturnValue(new Promise((resolve) => (resolveSignup = resolve)))
    await render(<Signup />)
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByText('Signing up…')).toBeTruthy())
    resolveSignup({ data: { meta: { is_authenticated: true } }, error: undefined })
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
  })

  it('styles the form container', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('signup-form').props.contentContainerStyle).toEqual(look.screen())
  })

  it('styles the heading', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('signup-heading').props.style).toEqual(look.heading(LIGHT))
  })

  it('styles the submit button and its label', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('signup-submit').props.style).toEqual(look.button(LIGHT))
    expect(screen.getByTestId('signup-submit-label').props.style).toEqual(look.buttonLabel(LIGHT))
  })

  it('styles the username, email and password inputs identically', async () => {
    await render(<Signup />)
    const expected = look.field(LIGHT)
    expect(screen.getByTestId('username-input').props.style).toEqual(expected)
    expect(screen.getByTestId('email-input').props.style).toEqual(expected)
    expect(screen.getByTestId('password-input').props.style).toEqual(expected)
  })

  it('styles the error message red', async () => {
    mockSignup.mockResolvedValue({ data: undefined, error: {} })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() => expect(screen.getByTestId('signup-error')).toBeTruthy())
    expect(screen.getByTestId('signup-error').props.style).toEqual(look.error(LIGHT))
  })

  it('links to the login screen', async () => {
    await render(<Signup />)
    expect(screen.getByTestId('login-link')).toBeTruthy()
    expect(screen.getByText('Already have an account? Log in')).toBeTruthy()
  })

  it('says to wait when refused for coming too often', async () => {
    mockSignup.mockResolvedValue({
      data: undefined,
      error: { status: 429 },
      response: new Response(null, { status: 429 }),
    })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('signup-error').props.children).toBe(
        'Too many requests. Wait a moment, then try again.'
      )
    )
    expect(mockReplace).not.toHaveBeenCalled()
  })

  describe.each(OFFERED)('under %s', (name, offered) => {
    beforeEach(() => {
      mockRequirement = name
    })

    it('asks for exactly its names, in its order, before the email and password', async () => {
      await render(<Signup />)
      expect(inputOrder()).toEqual([...offered.map((field) => TEST_IDS[field]), 'email-input', 'password-input'])
      for (const field of offered) {
        expect(screen.getByTestId(TEST_IDS[field]).props.placeholder).toBe(PLACEHOLDERS[field])
        expect(screen.getByTestId(TEST_IDS[field]).props.value).toBe('')
        expect(screen.getByTestId(TEST_IDS[field]).props.autoCapitalize).toBe(field === 'username' ? 'none' : 'words')
      }
    })

    it('sends only its names, with the email and password', async () => {
      mockSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
      await render(<Signup />)
      for (const field of offered) await fireEvent.changeText(screen.getByTestId(TEST_IDS[field]), VALUES[field])
      await fireEvent.changeText(screen.getByTestId('email-input'), 'jane@test.test')
      await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
      await fireEvent.press(screen.getByTestId('signup-submit'))
      await waitFor(() => expect(mockReplace).toHaveBeenCalled())
      expect(mockSignup).toHaveBeenCalledWith({
        email: 'jane@test.test',
        password: 'correct-horse',
        ...Object.fromEntries(offered.map((field) => [field, VALUES[field]])),
      })
    })
  })

  it('asks for no phone number while accounts have none', async () => {
    await render(<Signup />)
    expect(screen.queryByTestId('phone-input')).toBeNull()
  })

  describe('with phone numbers', () => {
    async function signUp(phone: string) {
      await render(<Signup />)
      await fireEvent.changeText(screen.getByTestId('username-input'), 'jane')
      await fireEvent.changeText(screen.getByTestId('email-input'), 'jane@test.test')
      if (phone) await fireEvent.changeText(screen.getByTestId('phone-input'), phone)
      await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
      await fireEvent.press(screen.getByTestId('signup-submit'))
    }

    it('asks for a required number after the email, on the phone keypad', async () => {
      mockPhone = 'required'
      await render(<Signup />)
      expect(inputOrder().slice(-3)).toEqual(['email-input', 'phone-input', 'password-input'])
      const input = screen.getByTestId('phone-input')
      expect([input.props.placeholder, input.props.keyboardType, input.props.autoComplete]).toEqual([
        'Phone number, with its + and country code',
        'phone-pad',
        'tel',
      ])
    })

    it('sends the number and goes to the code step allauth says is owed', async () => {
      mockPhone = 'required'
      mockSignup.mockResolvedValue({
        data: undefined,
        error: { status: 401, data: { flows: [{ id: 'verify_phone', is_pending: true }] } },
      })
      await signUp('+14155550123')
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/verify-phone'))
      expect(mockSignup).toHaveBeenCalledWith(expect.objectContaining({ phone: '+14155550123' }))
      expect(screen.queryByTestId('signup-error')).toBeNull()
    })

    it('labels an optional number so, and sends none when it is left empty', async () => {
      mockPhone = 'optional'
      mockSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
      await signUp('')
      await waitFor(() => expect(mockReplace).toHaveBeenCalled())
      expect(screen.getByTestId('phone-input').props.placeholder).toBe(
        'Phone number (optional), with its + and country code'
      )
      expect(mockSignup.mock.calls[0][0]).not.toHaveProperty('phone')
    })
  })
})

describe('Signup under mandatory email verification', () => {
  it('says the link is on its way to the address, not that sign-up failed', async () => {
    jest.clearAllMocks()
    mockSignup.mockResolvedValue({
      data: undefined,
      error: { status: 401, data: { flows: [{ id: 'verify_email', is_pending: true }] } },
    })
    await render(<Signup />)
    await fireEvent.changeText(screen.getByTestId('email-input'), 'jane@test.test')
    await fireEvent.press(screen.getByTestId('signup-submit'))

    await waitFor(() => expect(screen.getByTestId('signup-verify-email')).toBeTruthy())
    expect(screen.getByTestId('signup-heading').props.children).toBe('Check your email')
    expect(screen.getByTestId('signup-verify-email-message').props.children).toBe(
      "We've sent a link to jane@test.test. Open it to finish signing up, then log in."
    )
    expect(screen.getByTestId('login-link').props.accessibilityHint).toBe('/login')
    expect(screen.getByText('Back to log in')).toBeTruthy()
    expect([screen.queryByTestId('signup-error'), mockPush.mock.calls, mockReplace.mock.calls]).toEqual([null, [], []])
  })
{%- if cookiecutter.invitations != "excluded" %}

  it('leaves for the code screen where an invitation named the address', async () => {
    mockWentToAddressCode.mockReset()
    mockWentToAddressCode.mockResolvedValueOnce(true)
    mockSignup.mockResolvedValue({
      data: undefined,
      error: { status: 401, data: { flows: [{ id: 'verify_email', is_pending: true }] } },
    })
    await render(<Signup />)
    await fireEvent.press(screen.getByTestId('signup-submit'))

    await waitFor(() => expect(mockWentToAddressCode).toHaveBeenCalled())
    expect(screen.queryByTestId('signup-verify-email')).toBeNull()
  })
{%- endif %}
})

{%- if cookiecutter.social_login != "excluded" %}

describe('Signup without passwords', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'true'
  })
  afterEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
  })

  it('asks for no details or password, only the providers and the way to log in', async () => {
    await render(<Signup />)

    for (const testID of ['email-input', 'password-input', 'signup-submit']) {
      expect(screen.queryByTestId(testID)).toBeNull()
    }
    expect(screen.getByTestId('login-link')).toBeTruthy()
  })
})
{%- endif %}

describe('Signup, with an age set', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequirement = 'username_with_optional_full'
    mockPhone = 'none'
    mockAccount = { minimum_age: 13, store_age_check: true, store_age_regions: ['US'] }
    mockStoreSays.mockResolvedValue('unknown')
  })

  afterEach(() => {
    mockAccount = {}
  })

  async function born() {
    await fireEvent.changeText(screen.getByTestId('birth-day-input'), '3')
    await fireEvent.changeText(screen.getByTestId('birth-month-input'), '7')
    await fireEvent.changeText(screen.getByTestId('birth-year-input'), '2020')
    await fireEvent.press(screen.getByTestId('signup-submit'))
  }

  it('sends nothing until a birth date is there', async () => {
    await render(<Signup />)
    await screen.findByTestId('birth-date')
    await fireEvent.press(screen.getByTestId('signup-submit'))

    expect(screen.getByTestId('signup-error').props.children).toBe('Enter your date of birth.')
    expect(mockStoreSays).not.toHaveBeenCalled()
    expect(mockSignup).not.toHaveBeenCalled()
  })

  it('sends nothing the store stops', async () => {
    mockStoreSays.mockResolvedValue('confirm_first')
    await render(<Signup />)
    await screen.findByTestId('birth-date')
    await born()

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/confirm-age'))
    expect(mockSignup).not.toHaveBeenCalled()
    expect(screen.queryByTestId('signup-error')).toBeNull()
  })

  it('sends it, and ends at the screen that says so when too young', async () => {
    mockSignup.mockResolvedValue({
      error: { errors: [{ code: 'too_young', param: 'birth_date', message: 'Too young.' }] },
    })
    await render(<Signup />)
    await screen.findByTestId('birth-date')
    await born()

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/too-young']]))
    expect(mockSignup.mock.calls[0][0]).toMatchObject({ birth_date: '2020-07-03', time_zone: expect.any(String) })
    expect(screen.queryByTestId('signup-error')).toBeNull()
  })
})
