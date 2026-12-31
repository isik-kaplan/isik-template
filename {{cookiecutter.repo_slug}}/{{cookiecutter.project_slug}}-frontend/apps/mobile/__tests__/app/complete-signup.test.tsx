import CompleteSignup from '@/app/complete-signup'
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

const mockPendingProviderSignup = jest.fn()
const mockCompleteProviderSignup = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    pendingProviderSignup: () => mockPendingProviderSignup(),
    completeProviderSignup: (...args: unknown[]) => mockCompleteProviderSignup(...args),
  }),
}))

{%- if cookiecutter.invitations != "excluded" %}
const mockWentToAddressCode = jest.fn()
jest.mock('@/lib/useAddressCode', () => ({ wentToAddressCode: () => mockWentToAddressCode() }))
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
let mockInvited: { email: string; invited_by: string | null } | undefined
jest.mock('@/lib/useInvitedAs', () => ({ useInvitedAs: () => mockInvited }))
{%- endif %}

type Account = { minimum_age?: number; store_age_check?: boolean; store_age_regions?: string[] }
let mockAccount: Account = {}
jest.mock('@/lib/authConfig', () => ({ authConfig: async () => ({ data: { data: { account: mockAccount } } }) }))
const mockStoreSays = jest.fn()
jest.mock('@/lib/storeAge', () => ({ storeSays: (...args: unknown[]) => mockStoreSays(...args) }))
jest.mock('@/lib/push', () => ({ forgetPush: jest.fn() }))
jest.mock('@/lib/api', () => ({ getApi: jest.fn() }))
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined }))

const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
}))

const pending = { data: { data: { user: { username: 'suggested', email: 'jane@test.test' } } } }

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

describe('CompleteSignup', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequirement = 'username_with_optional_full'
    mockPhone = 'none'
  })

  it('redirects to login when there is no pending signup', async () => {
    mockPendingProviderSignup.mockResolvedValue({ data: undefined })
    await render(<CompleteSignup />)
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
  })

{% if cookiecutter.invitations != "excluded" %}  it("leaves for the code screen when a provider's sign-in still owes an invited address's code", async () => {
    mockWentToAddressCode.mockResolvedValueOnce(true)
    mockPendingProviderSignup.mockResolvedValue({ data: undefined })
    await render(<CompleteSignup />)
    await waitFor(() => expect(mockWentToAddressCode).toHaveBeenCalled())
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it.each([
    [true, []],
    [false, [['/login']]],
  ])('leaves for the code screen once signed up, where one is awaited: %s', async (awaited, replaced) => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({
      data: undefined,
      error: { status: 401, data: { flows: [{ id: 'verify_email', is_pending: true }] } },
    })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    mockWentToAddressCode.mockResolvedValueOnce(awaited)
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(mockWentToAddressCode).toHaveBeenCalled())
    await waitFor(() => expect(mockReplace.mock.calls).toEqual(replaced))
  })

  it('signs up with the invited address where the provider puts another one first', async () => {
    mockInvited = { email: 'work@test.test', invited_by: null }
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-email').props.children).toBe('work@test.test'))
    mockInvited = undefined
  })

{% endif %}  it('renders nothing while the pending signup is loading', async () => {
    mockPendingProviderSignup.mockReturnValue(new Promise(() => undefined))
    const { toJSON } = await render(<CompleteSignup />)
    expect(toJSON()).toBeNull()
  })

  it('prefills the suggested username and shows the fixed email', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-email')).toBeTruthy())
    expect(screen.getByTestId('complete-signup-email').props.children).toBe('jane@test.test')
    expect(screen.getByTestId('username-input').props.value).toBe('suggested')
    expect(screen.getByTestId('complete-signup-heading').props.children).toBe('Finish setting up your account')
    expect(screen.getByTestId('username-input').props.placeholder).toBe('Username')
    expect(screen.getByTestId('password-input').props.placeholder).toBe('Password')
  })

{% if cookiecutter.legal_documents != "excluded" %}  it('says finishing a social signup is agreeing to the legal documents', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('legal-consent-notice')).toBeTruthy())
  })

{% endif %}  it('shows the idle "Finish signing up" label before any submission', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit-label')).toBeTruthy())
    expect(screen.getByTestId('complete-signup-submit-label').props.children).toBe('Finish signing up')
  })

  it('starts with an empty password field', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('password-input')).toBeTruthy())
    expect(screen.getByTestId('password-input').props.value).toBe('')
  })

  it('logs straight in when completing the signup also authenticates', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    expect(mockCompleteProviderSignup).toHaveBeenCalledWith({
      username: 'suggested',
      first_name: '',
      last_name: '',
      email: 'jane@test.test',
      password: 'correct-horse',
    })
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
  })

  it('sends back to login when the account is created but needs separate email verification', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({ data: undefined, error: {} })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
  })

  it('sends back to login when the response carries an empty errors array (no real failure)', async () => {
    // An account created but awaiting email verification looks exactly like this.
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({ data: undefined, error: { errors: [] } })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
  })

  it('shows the server error message when completing signup fails with one', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({
      data: undefined,
      error: { errors: [{ code: 'username_taken', param: 'username', message: 'That username is taken.' }] },
    })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(screen.getByTestId('complete-signup-error')).toBeTruthy())
    expect(screen.getByTestId('complete-signup-error').props.children).toBe('That username is taken.')
    expect(mockReplace).not.toHaveBeenCalledWith('/(authenticated)/home')
  })

  it('clears a previous error message as soon as a new submission starts', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValueOnce({
      data: undefined,
      error: { errors: [{ code: 'username_taken', message: 'That username is taken.' }] },
    })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(screen.getByTestId('complete-signup-error')).toBeTruthy())

    let resolveComplete: (value: unknown) => void = () => undefined
    mockCompleteProviderSignup.mockReturnValue(new Promise((resolve) => (resolveComplete = resolve)))
    // Not awaited - see "shows a submitting state" below for why.
    fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(screen.queryByTestId('complete-signup-error')).toBeNull())
    resolveComplete({ data: { meta: { is_authenticated: true } }, error: undefined })
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
  })

  it('re-enables the submit button and resets its label after a failed submission', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({
      data: undefined,
      error: { errors: [{ code: 'username_taken', message: 'That username is taken.' }] },
    })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(screen.getByTestId('complete-signup-error')).toBeTruthy())
    expect(screen.getByTestId('complete-signup-submit').props.accessibilityState.disabled).toBe(false)
    expect(screen.getByTestId('complete-signup-submit-label').props.children).toBe('Finish signing up')
  })

  it('shows a submitting state while the request is in flight', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    let resolveComplete: (value: unknown) => void = () => undefined
    mockCompleteProviderSignup.mockReturnValue(new Promise((resolve) => (resolveComplete = resolve)))
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(screen.getByText('Saving…')).toBeTruthy())
    resolveComplete({ data: { meta: { is_authenticated: true } }, error: undefined })
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home'))
  })

  it('styles the form container and heading', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-form')).toBeTruthy())
    expect(screen.getByTestId('complete-signup-form').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('complete-signup-heading').props.style).toEqual(look.heading(LIGHT))
  })

  it('says to wait when refused for coming too often, rather than taking the refusal for an account made', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({
      data: undefined,
      error: { status: 429 },
      response: new Response(null, { status: 429 }),
    })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('complete-signup-submit')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() =>
      expect(screen.getByTestId('complete-signup-error').props.children).toBe(
        'Too many requests. Wait a moment, then try again.'
      )
    )
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('starts the handle empty when the provider suggests none', async () => {
    mockPendingProviderSignup.mockResolvedValue({ data: { data: { user: { email: 'jane@test.test' } } } })
    await render(<CompleteSignup />)
    await waitFor(() => expect(screen.getByTestId('username-input')).toBeTruthy())
    expect(screen.getByTestId('username-input').props.value).toBe('')
  })

  describe.each(OFFERED)('under %s', (name, offered) => {
    beforeEach(() => {
      mockRequirement = name
    })

    it('asks for exactly its names, in its order, before the password', async () => {
      mockPendingProviderSignup.mockResolvedValue(pending)
      await render(<CompleteSignup />)
      await waitFor(() => expect(screen.getByTestId('password-input')).toBeTruthy())
      expect(inputOrder()).toEqual([...offered.map((field) => TEST_IDS[field]), 'password-input'])
      for (const field of offered) {
        expect(screen.getByTestId(TEST_IDS[field]).props.placeholder).toBe(PLACEHOLDERS[field])
      }
    })

    it('sends only its names, the suggested handle only where one is asked for', async () => {
      mockPendingProviderSignup.mockResolvedValue(pending)
      mockCompleteProviderSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
      await render(<CompleteSignup />)
      await waitFor(() => expect(screen.getByTestId('password-input')).toBeTruthy())
      for (const field of offered) {
        if (field !== 'username') await fireEvent.changeText(screen.getByTestId(TEST_IDS[field]), VALUES[field])
      }
      await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
      await fireEvent.press(screen.getByTestId('complete-signup-submit'))
      await waitFor(() => expect(mockReplace).toHaveBeenCalled())
      expect(mockCompleteProviderSignup).toHaveBeenCalledWith({
        email: 'jane@test.test',
        password: 'correct-horse',
        ...Object.fromEntries(offered.map((field) => [field, field === 'username' ? 'suggested' : VALUES[field]])),
      })
    })
  })

  it('asks for no phone number while accounts have none', async () => {
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    await screen.findByTestId('complete-signup-form')
    expect(screen.queryByTestId('phone-input')).toBeNull()
  })

  it.each([
    ['required', 'Phone number, with its + and country code'],
    ['optional', 'Phone number (optional), with its + and country code'],
  ] as const)('asks for a %s number', async (mode, placeholder) => {
    mockPhone = mode
    mockPendingProviderSignup.mockResolvedValue(pending)
    await render(<CompleteSignup />)
    expect((await screen.findByTestId('phone-input')).props.placeholder).toBe(placeholder)
  })

  it('sends the number a provider signup needs and goes to its code step', async () => {
    mockPhone = 'required'
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({
      data: undefined,
      error: { status: 401, data: { flows: [{ id: 'verify_phone', is_pending: true }] } },
    })
    await render(<CompleteSignup />)
    await fireEvent.changeText(await screen.findByTestId('phone-input'), '+14155550123')
    await fireEvent.changeText(screen.getByTestId('password-input'), 'correct-horse')
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/verify-phone'))
    expect(mockCompleteProviderSignup).toHaveBeenCalledWith(expect.objectContaining({ phone: '+14155550123' }))
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('sends no number when an optional one is left empty', async () => {
    mockPhone = 'optional'
    mockPendingProviderSignup.mockResolvedValue(pending)
    mockCompleteProviderSignup.mockResolvedValue({ data: { meta: { is_authenticated: true } }, error: undefined })
    await render(<CompleteSignup />)
    await fireEvent.changeText(await screen.findByTestId('password-input'), 'correct-horse')
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalled())
    expect(mockCompleteProviderSignup.mock.calls[0][0]).not.toHaveProperty('phone')
  })
})

describe('CompleteSignup, with an age set', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequirement = 'username_with_optional_full'
    mockPhone = 'none'
    mockAccount = { minimum_age: 13, store_age_check: true, store_age_regions: ['US'] }
    mockStoreSays.mockResolvedValue('unknown')
    mockPendingProviderSignup.mockResolvedValue(pending)
  })

  afterEach(() => {
    mockAccount = {}
  })

  async function born() {
    await fireEvent.changeText(screen.getByTestId('birth-day-input'), '3')
    await fireEvent.changeText(screen.getByTestId('birth-month-input'), '7')
    await fireEvent.changeText(screen.getByTestId('birth-year-input'), '2020')
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))
  }

  it('sends nothing until a birth date is there', async () => {
    await render(<CompleteSignup />)
    await screen.findByTestId('birth-date')
    await fireEvent.press(screen.getByTestId('complete-signup-submit'))

    expect(screen.getByTestId('complete-signup-error').props.children).toBe('Enter your date of birth.')
    expect(mockStoreSays).not.toHaveBeenCalled()
    expect(mockCompleteProviderSignup).not.toHaveBeenCalled()
  })

  it('sends nothing the store stops', async () => {
    mockStoreSays.mockResolvedValue('confirm_first')
    await render(<CompleteSignup />)
    await screen.findByTestId('birth-date')
    await born()

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/confirm-age'))
    expect(mockCompleteProviderSignup).not.toHaveBeenCalled()
    expect(screen.queryByTestId('complete-signup-error')).toBeNull()
  })

  it('sends it, and ends at the screen that says so when too young', async () => {
    mockCompleteProviderSignup.mockResolvedValue({
      error: { errors: [{ code: 'too_young', param: 'birth_date', message: 'Too young.' }] },
    })
    await render(<CompleteSignup />)
    await screen.findByTestId('birth-date')
    await born()

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/too-young']]))
    expect(mockCompleteProviderSignup.mock.calls[0][0]).toMatchObject({
      birth_date: '2020-07-03',
      time_zone: expect.any(String),
    })
    expect(screen.queryByTestId('complete-signup-error')).toBeNull()
  })
})
