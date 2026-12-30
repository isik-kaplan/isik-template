import ProfilePasskeys from '@/app/(authenticated)/profile/passkeys'
import { asked, sayingYes } from '@/jest/sayingYes'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const mockAuthenticators = jest.fn()
const mockCreationOptions = jest.fn()
const mockConfig = jest.fn()
const mockAddWebauthn = jest.fn()
const mockRemoveWebauthn = jest.fn()
const mockRecoveryCodes = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    authenticators: () => mockAuthenticators(),
    config: () => mockConfig(),
    webauthnCreationOptions: (passwordless: boolean) => mockCreationOptions(passwordless),
    addWebauthn: (credential: unknown) => mockAddWebauthn(credential),
    removeWebauthn: (ids: number[]) => mockRemoveWebauthn(ids),
    recoveryCodes: () => mockRecoveryCodes(),
  }),
}))
const mockCreatePasskey = jest.fn()
jest.mock('@/lib/passkeys', () => ({ createPasskey: (options: unknown) => mockCreatePasskey(options) }))

// Midday UTC, so the day is the same in every time zone.
const ADDED = Date.UTC(2026, 5, 15, 12) / 1000
const PASSKEY = { type: 'webauthn', id: 7, name: 'iPhone', created_at: ADDED, last_used_at: null }
const LISTED = { data: { data: [{ type: 'totp', created_at: ADDED }, PASSKEY] } }
const OPTIONS = { data: { data: { creation_options: { publicKey: { challenge: 'c' } } } } }
const CREDENTIAL = { id: 'credential' }
const STALE = { data: undefined, error: { status: 401, data: { flows: [{ id: 'reauthenticate' }] } } }

describe('ProfilePasskeys', () => {
  beforeEach(() => {
    sayingYes()
    jest.clearAllMocks()
    mockAuthenticators.mockResolvedValue(LISTED)
    mockCreationOptions.mockResolvedValue(OPTIONS)
    mockCreatePasskey.mockResolvedValue(CREDENTIAL)
    mockConfig.mockResolvedValue({ data: { data: { account: {}, mfa: { passkey_login_enabled: false } } } })
  })

  it('lists the passkeys alone, each with the day it was added', async () => {
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-name').props.children).toBe('iPhone'))
    expect(screen.getByTestId('profile-passkeys-heading').props.children).toBe('Passkeys')
    expect(screen.getByTestId('passkey-7-added').props.children).toBe(
      `Added ${new Date(ADDED * 1000).toLocaleDateString()}`
    )
    expect(screen.queryAllByTestId(/^passkey-\d+$/)).toHaveLength(1)
    expect(screen.queryByTestId('profile-passkeys-none')).toBeNull()
  })

  it.each([
    ['none', { data: { data: [{ type: 'totp', created_at: ADDED }] } }],
    ['no answer', { data: undefined }],
  ])('says there are none with %s, and a nameless one reads blank', async (_, answer) => {
    mockAuthenticators.mockResolvedValue(answer)
    const view = await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-none').props.children).toBe('No passkeys yet.'))
    await view.unmount()

    mockAuthenticators.mockResolvedValue({ data: { data: [{ ...PASSKEY, name: undefined }] } })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-name').props.children).toBe(''))
  })

  it('adds the passkey the sheet makes with fresh options, and lists it', async () => {
    mockAuthenticators.mockResolvedValueOnce({ data: { data: [] } })
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: false } },
    })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-none')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    expect(mockCreationOptions).toHaveBeenCalledWith(false)
    expect(mockCreatePasskey).toHaveBeenCalledWith({ publicKey: { challenge: 'c' } })
    expect(mockAddWebauthn).toHaveBeenCalledWith(CREDENTIAL)
    await waitFor(() => expect(screen.getByTestId('passkey-7')).toBeTruthy())
    expect(mockRecoveryCodes).not.toHaveBeenCalled()
    expect(screen.getByTestId('profile-passkeys-add').props.accessibilityState.disabled).toBe(false)
  })

  it.each([
    ['may', { data: { data: { account: {}, mfa: { passkey_login_enabled: true } } } }, true],
    ['did not say', { data: undefined }, false],
  ])('asks for a passkey that signs in alone exactly where allauth says one %s', async (_, config, alone) => {
    mockConfig.mockResolvedValue(config)
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: false } },
    })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-add')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    expect(mockCreationOptions).toHaveBeenCalledWith(alone)
  })

  it('shows the recovery codes a first factor makes, once', async () => {
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: true } },
    })
    mockRecoveryCodes.mockResolvedValueOnce({ data: { data: { unused_codes: ['aaaa1111', 'bbbb2222'] } } })
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-codes').props.children).toBe('aaaa1111\nbbbb2222'))
    expect(screen.getByTestId('profile-passkeys-codes-label')).toBeTruthy()
  })

  it('shows no codes when allauth no longer shows them', async () => {
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: true } },
    })
    mockRecoveryCodes.mockResolvedValueOnce({ data: undefined })
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() => expect(mockAuthenticators).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('profile-passkeys-codes')).toBeNull()
  })

  it('forgets an earlier failure once they try again', async () => {
    mockAddWebauthn.mockResolvedValueOnce({ error: { status: 400, errors: [{ message: 'Taken.' }] } })
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-error')).toBeTruthy())
    // The second attempt is dismissed, so only the clearing can take the first one's error away.
    mockCreatePasskey.mockResolvedValueOnce(null)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() => expect(screen.queryByTestId('profile-passkeys-error')).toBeNull())
  })

  it('adds nothing when they dismiss the sheet, and says nothing', async () => {
    mockCreatePasskey.mockResolvedValue(null)
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    expect(mockAddWebauthn).not.toHaveBeenCalled()
    expect(screen.queryByTestId('profile-passkeys-error')).toBeNull()
  })

  it.each([
    ['the options', () => mockCreationOptions.mockResolvedValue(STALE)],
    ['the adding', () => mockAddWebauthn.mockResolvedValue(STALE)],
  ])(
    'says nothing when %s finds the sign-in stale: the fetch underneath sends it to prove it is them',
    async (_, arrange) => {
      arrange()
      await render(<ProfilePasskeys />)
      await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
      expect(screen.queryByTestId('profile-passkeys-error')).toBeNull()
    }
  )

  it.each([
    [
      "allauth's words",
      () => mockAddWebauthn.mockResolvedValue({ error: { status: 400, errors: [{ message: 'Taken.' }] } }),
      'Taken.',
    ],
    [
      'its own words',
      () => mockCreationOptions.mockResolvedValue({ error: { status: 409, errors: [] } }),
      'Could not add the passkey.',
    ],
    [
      'its own words when the sheet fails',
      () => mockCreatePasskey.mockRejectedValue(new Error('no')),
      'Could not add the passkey.',
    ],
    [
      'how long to wait',
      () =>
        mockAddWebauthn.mockResolvedValue({
          response: new Response(null, { status: 429, headers: { 'Retry-After': '6' } }),
        }),
      'Too many requests. Try again in 6 seconds.',
    ],
  ])('says why it could not add one, in %s', async (_, arrange, said) => {
    arrange()
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    expect(screen.getByTestId('profile-passkeys-error').props.children).toBe(said)
    expect(screen.getByTestId('profile-passkeys-add').props.accessibilityState.disabled).toBe(false)
  })

  it('removes a passkey by its id and lists what is left', async () => {
    mockRemoveWebauthn.mockResolvedValue({ data: { status: 200 } })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
    mockAuthenticators.mockResolvedValue({ data: { data: [] } })
    await fireEvent.press(screen.getByTestId('passkey-7-remove'))
    expect(asked()).toEqual(['Remove “iPhone”?', "You can't sign in with it any more.", 'Remove'])
    expect(mockRemoveWebauthn).toHaveBeenCalledWith([7])
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-none')).toBeTruthy())
  })

  it.each([
    ["allauth's words", { error: { status: 400, errors: [{ message: 'Last factor.' }] } }, 'Last factor.'],
    ['its own words', { error: { status: 400, errors: [] } }, 'Could not remove the passkey.'],
    ["its own words without any of allauth's", { error: { status: 500 } }, 'Could not remove the passkey.'],
    [
      'how long to wait',
      { response: new Response(null, { status: 429 }) },
      'Too many requests. Wait a moment, then try again.',
    ],
  ])('says why it could not remove one, in %s, and keeps it listed', async (_, answer, said) => {
    mockRemoveWebauthn.mockResolvedValue(answer)
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('passkey-7-remove'))
    expect(screen.getByTestId('profile-passkeys-error').props.children).toBe(said)
    expect(screen.getByTestId('passkey-7')).toBeTruthy()
  })

  it('says nothing when removing finds the sign-in stale', async () => {
    mockRemoveWebauthn.mockResolvedValue(STALE)
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('passkey-7-remove'))
    expect(screen.queryByTestId('profile-passkeys-error')).toBeNull()
  })

  it('holds every button while a change is out', async () => {
    mockCreationOptions.mockReturnValue(new Promise(() => {}))
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
    // Not awaited: fireEvent's act() would wait on the never-resolving options.
    fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-add').props.accessibilityState.disabled).toBe(true))
    expect(screen.getByTestId('passkey-7-remove').props.accessibilityState.disabled).toBe(true)
  })

  it.each([
    ['the list', 'list'],
    ['the options', 'options'],
    ['the sheet', 'sheet'],
    ['the adding', 'add'],
    ['the codes', 'codes'],
    ['a failure', 'failure'],
    ['the removing', 'remove'],
  ])('heeds nothing it hears after the screen has gone: %s', async (_, late) => {
    let settle: (value: unknown) => void = () => undefined
    const held = new Promise((resolve) => (settle = resolve))
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: true } },
    })
    if (late === 'list') mockAuthenticators.mockReturnValueOnce(held)
    if (late === 'options') mockCreationOptions.mockReturnValue(held)
    if (late === 'sheet') mockCreatePasskey.mockReturnValue(held)
    if (late === 'add') mockAddWebauthn.mockReturnValue(held)
    if (late === 'codes') mockRecoveryCodes.mockReturnValue(held)
    if (late === 'failure') mockCreatePasskey.mockReturnValue(held.then(() => Promise.reject(new Error('no'))))
    if (late === 'remove') mockRemoveWebauthn.mockReturnValue(held)
    const view = await render(<ProfilePasskeys />)
    if (late !== 'list') {
      await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
      // Not awaited: the answer stays out until the screen has gone.
      fireEvent.press(screen.getByTestId(late === 'remove' ? 'passkey-7-remove' : 'profile-passkeys-add'))
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
    await view.unmount()
    const calls = mockAuthenticators.mock.calls.length
    const added = { data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: true } } }
    const answers: Record<string, unknown> = { options: OPTIONS, sheet: CREDENTIAL }
    settle(answers[late] ?? added)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(mockAuthenticators).toHaveBeenCalledTimes(calls)
    if (late === 'options') expect(mockCreatePasskey).not.toHaveBeenCalled()
    if (late === 'sheet') expect(mockAddWebauthn).not.toHaveBeenCalled()
  })

  it('explains passkeys and labels its buttons and the codes', async () => {
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: true } },
    })
    mockRecoveryCodes.mockResolvedValueOnce({ data: { data: { unused_codes: ['aaaa1111'] } } })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())

    expect(screen.getByTestId('profile-passkeys-hint').props.children).toBe(
      'A passkey on this phone signs you in a second time with your face, fingerprint or screen lock.'
    )
    expect(within(screen.getByTestId('passkey-7-remove')).getByText('Remove')).toBeTruthy()
    expect(within(screen.getByTestId('profile-passkeys-add')).getByText('Add a passkey')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
    await waitFor(() =>
      expect(screen.getByTestId('profile-passkeys-codes-label').props.children).toBe(
        'Recovery codes. Keep them somewhere safe: each one signs you in once if you lose your phone.'
      )
    )
  })

  it('asks for a passkey that only proves a second time where the config names no MFA', async () => {
    mockConfig.mockResolvedValue({ data: { data: { account: {} } } })
    mockAddWebauthn.mockResolvedValue({
      data: { status: 200, data: PASSKEY, meta: { recovery_codes_generated: false } },
    })
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))

    expect(mockCreationOptions).toHaveBeenCalledWith(false)
    expect(screen.queryByTestId('profile-passkeys-error')).toBeNull()
  })

  it('says it could not add one when the adding is refused without words', async () => {
    mockAddWebauthn.mockResolvedValue({ error: { status: 400, errors: [] } })
    await render(<ProfilePasskeys />)
    await fireEvent.press(screen.getByTestId('profile-passkeys-add'))

    expect(screen.getByTestId('profile-passkeys-error').props.children).toBe('Could not add the passkey.')
  })

  it('holds every button while a removal is out, and clears the last error', async () => {
    mockRemoveWebauthn.mockResolvedValueOnce({ error: { status: 400, errors: [] } })
    await render(<ProfilePasskeys />)
    await waitFor(() => expect(screen.getByTestId('passkey-7-remove')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('passkey-7-remove'))
    expect(screen.getByTestId('profile-passkeys-error')).toBeTruthy()
    expect(screen.getByTestId('passkey-7-remove').props.accessibilityState.disabled).toBe(false)

    mockRemoveWebauthn.mockReturnValue(new Promise(() => {}))
    // Not awaited: fireEvent's act() would wait on the never-resolving removal.
    fireEvent.press(screen.getByTestId('passkey-7-remove'))
    await waitFor(() => expect(screen.getByTestId('profile-passkeys-add').props.accessibilityState.disabled).toBe(true))
    expect(screen.queryByTestId('profile-passkeys-error')).toBeNull()
  })
})
