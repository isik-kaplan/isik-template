import ProfileTwoFactor from '@/app/(authenticated)/profile/two-factor'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Linking } from 'react-native'

const mockTotpStatus = jest.fn()
const mockActivateTotp = jest.fn()
const mockRecoveryCodes = jest.fn()
const mockAuthenticators = jest.fn()
const mockDeactivateTotp = jest.fn()
const mockRegenerate = jest.fn()
const mockLogout = jest.fn()
const mockMarkSecondFactorSetup = jest.fn()
jest.mock('@/lib/session', () => ({
  PROVE_ROUTE: '/prove',
  markSecondFactorSetup: (open: boolean) => mockMarkSecondFactorSetup(open),
  getAuthApi: () => ({
    totpStatus: () => mockTotpStatus(),
    activateTotp: (code: string) => mockActivateTotp(code),
    recoveryCodes: () => mockRecoveryCodes(),
    authenticators: () => mockAuthenticators(),
    deactivateTotp: () => mockDeactivateTotp(),
    regenerateRecoveryCodes: () => mockRegenerate(),
    logout: () => mockLogout(),
  }),
}))

const mockSecondFactor = jest.fn()
const mockTotpSupported = jest.fn()
jest.mock('@/lib/secondFactor', () => ({
  ...jest.requireActual('@/lib/secondFactor'),
  useSecondFactor: () => mockSecondFactor(),
  useTotpSupported: () => mockTotpSupported(),
}))

{%- if cookiecutter.offline != "excluded" %}
const mockForgetCopy = jest.fn()
const mockMaySignOut = jest.fn()
jest.mock('@/lib/offline', () => ({
  forgetCopy: () => mockForgetCopy(),
  maySignOut: () => mockMaySignOut(),
}))
{%- endif %}
const mockForgetPush = jest.fn()
jest.mock('@/lib/push', () => ({ forgetPush: () => mockForgetPush() }))
jest.mock('@/lib/config', () => ({ webOrigin: () => 'https://example.test' }))
const mockPasskeysSupported = jest.fn()
jest.mock('@/lib/passkeys', () => ({ passkeysSupported: () => mockPasskeysSupported() }))

const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    router: {
      replace: (...args: unknown[]) => mockReplace(...args),
      push: (...args: unknown[]) => mockPush(...args),
      back: jest.fn(),
    },
    Link: ({ children, testID, href }: { children: unknown; testID?: string; href: string }) => (
      <Text testID={testID} accessibilityHint={href}>
        {children}
      </Text>
    ),
  }
})

const TOTP_URL = 'otpauth://totp/Example:jane?secret=JBSWY3DPEHPK3PXP'
const NOT_SET_UP = { data: undefined, error: { status: 404, meta: { secret: 'JBSWY3DPEHPK3PXP', totp_url: TOTP_URL } } }
const SET_UP = { data: { status: 200, data: { type: 'totp' } }, error: undefined }
const CODES = { data: { data: { unused_codes: ['aaaa1111', 'bbbb2222'] } } }

describe('ProfileTwoFactor', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSecondFactor.mockReturnValue(undefined)
    mockTotpSupported.mockReturnValue(true)
    mockTotpStatus.mockResolvedValue(NOT_SET_UP)
    mockForgetPush.mockResolvedValue(undefined)
{%- if cookiecutter.offline != "excluded" %}
    mockForgetCopy.mockResolvedValue(undefined)
    mockMaySignOut.mockResolvedValue(true)
{%- endif %}
    mockPasskeysSupported.mockReturnValue(false)
    mockAuthenticators.mockResolvedValue({ data: { data: [{ type: 'totp' }] } })
  })

  it('says while it is open, so its own refused calls do not send it to itself', async () => {
    const { unmount } = await render(<ProfileTwoFactor />)
    expect(mockMarkSecondFactorSetup.mock.calls).toEqual([[true]])
    await unmount()
    expect(mockMarkSecondFactorSetup.mock.calls).toEqual([[true], [false]])
  })

  it('shows the key to copy, opens it in an authenticator app, and sends people to the web for the rest', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await render(<ProfileTwoFactor />)
    expect(screen.getByTestId('profile-two-factor-heading').props.children).toBe('Two-factor authentication')
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-secret').props.children).toBe('JBSWY3DPEHPK3PXP'))
    expect(screen.getByTestId('profile-two-factor-secret').props.selectable).toBe(true)
    expect(screen.getByTestId('profile-two-factor-off').props.children).toBe(
      'Two-factor authentication is off. Add this key to an authenticator app, then enter the code it shows.'
    )
    expect(screen.getByText('Key')).toBeTruthy()
    const field = screen.getByTestId('profile-two-factor-code')
    expect(field.props.value).toBe('')
    expect(field.props.placeholder).toBe('Code from the app')
    expect(field.props.keyboardType).toBe('number-pad')
    expect(field.props.autoComplete).toBe('one-time-code')
    expect(screen.getByText('Turn on')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('profile-two-factor-open-app'))
    await fireEvent.press(screen.getByTestId('profile-two-factor-web-link'))

    expect(openURL.mock.calls).toEqual([[TOTP_URL], ['https://example.test/profile/two-factor']])
    expect(screen.getByText('Open in authenticator app')).toBeTruthy()
    expect(screen.getByTestId('profile-two-factor-web-note').props.children).toContain('managed on the web')
    expect(screen.getByText('Open on the web')).toBeTruthy()
    expect(screen.queryByTestId('profile-two-factor-required')).toBeNull()
    expect(screen.queryByTestId('profile-two-factor-logout')).toBeNull()
    // Recovery codes are counted only once the app is on.
    expect(mockAuthenticators).not.toHaveBeenCalled()
    openURL.mockRestore()
  })

  it('offers no authenticator app when allauth supports none, only the web', async () => {
    mockTotpSupported.mockReturnValue(false)
    await render(<ProfileTwoFactor />)
    expect(mockTotpStatus).not.toHaveBeenCalled()
    expect(screen.queryByTestId('profile-two-factor-secret')).toBeNull()
    expect(screen.getByTestId('profile-two-factor-web-link')).toBeTruthy()
  })

  it('shows nothing of the app setup while allauth has not answered', async () => {
    mockTotpStatus.mockReturnValue(new Promise(() => undefined))
    await render(<ProfileTwoFactor />)
    expect(screen.queryByTestId('profile-two-factor-off')).toBeNull()
    expect(screen.queryByTestId('profile-two-factor-on')).toBeNull()
    expect(screen.queryByTestId('profile-two-factor-load-error')).toBeNull()
  })

  it.each([
    [
      'allauth gives its reason',
      { status: 409, errors: [{ code: 'unverified_email', message: 'Verify first.' }] },
      'Verify first.',
    ],
    ['allauth gives none', undefined, "Two-factor authentication can't be set up right now."],
    ['allauth lists no error', { status: 500, errors: [] }, "Two-factor authentication can't be set up right now."],
  ])('says it cannot be set up when %s', async (_, error, message) => {
    mockTotpStatus.mockResolvedValue({ data: undefined, error })
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-load-error').props.children).toBe(message))
    expect(screen.queryByTestId('profile-two-factor-code')).toBeNull()
  })

  it('sets nothing once it is gone', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    let answer: (value: unknown) => void = () => undefined
    mockTotpStatus.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { unmount } = await render(<ProfileTwoFactor />)
    await unmount()
    answer(NOT_SET_UP)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('turns it on with the trimmed code, shows the recovery codes, then goes on home', async () => {
    mockActivateTotp.mockResolvedValue(SET_UP)
    mockRecoveryCodes.mockResolvedValue(CODES)
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.changeText(screen.getByTestId('profile-two-factor-code'), ' 123456 ')
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))

    await waitFor(() =>
      expect(screen.getByTestId('profile-two-factor-codes').props.children).toBe('aaaa1111\nbbbb2222')
    )
    expect(mockActivateTotp).toHaveBeenCalledWith('123456')
    expect(screen.getByTestId('profile-two-factor-codes').props.selectable).toBe(true)
    expect(screen.getByText(/Keep them somewhere safe/)).toBeTruthy()
    expect(screen.getByTestId('profile-two-factor-on').props.children).toBe('Two-factor authentication is on.')
    expect(screen.queryByTestId('profile-two-factor-code')).toBeNull()

    await fireEvent.press(screen.getByTestId('profile-two-factor-continue'))
    expect(mockReplace).toHaveBeenCalledWith('/(authenticated)/home')
    expect(screen.getByText('Continue')).toBeTruthy()
  })

  it('says when the recovery codes can no longer be shown', async () => {
    mockActivateTotp.mockResolvedValue(SET_UP)
    mockRecoveryCodes.mockResolvedValue({ data: undefined })
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-codes-hidden')).toBeTruthy())
    expect(screen.getByText(/can't be shown again/)).toBeTruthy()
  })

  it('already on: says so and shows the recovery codes on asking, with nowhere to continue to', async () => {
    mockTotpStatus.mockResolvedValue(SET_UP)
    mockRecoveryCodes.mockResolvedValue(CODES)
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-on')).toBeTruthy())
    expect(screen.queryByTestId('profile-two-factor-codes')).toBeNull()
    expect(screen.getByText('Show recovery codes')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('profile-two-factor-show-codes'))

    await waitFor(() => expect(screen.getByTestId('profile-two-factor-codes')).toBeTruthy())
    expect(screen.queryByTestId('profile-two-factor-show-codes')).toBeNull()
    expect(screen.queryByTestId('profile-two-factor-continue')).toBeNull()
  })

  it.each([
    [
      "allauth's reason",
      { data: undefined, error: { status: 400, errors: [{ code: 'incorrect_code', message: 'Incorrect code.' }] } },
      'Incorrect code.',
    ],
    ['its own message', { data: undefined, error: { status: 400, errors: [] } }, 'That code is not right.'],
    [
      'how long to wait',
      { data: undefined, error: {}, response: new Response(null, { status: 429, headers: { 'Retry-After': '12' } }) },
      'Too many requests. Try again in 12 seconds.',
    ],
  ])('shows %s when the code is refused, and keeps the form', async (_, answer, message) => {
    mockActivateTotp.mockResolvedValue(answer)
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-error').props.children).toBe(message))
    expect(screen.getByTestId('profile-two-factor-secret')).toBeTruthy()
    expect(mockRecoveryCodes).not.toHaveBeenCalled()
  })

  it('says the code is not right when allauth refuses it without saying why', async () => {
    mockActivateTotp.mockResolvedValue({ data: undefined, error: { status: 400 } })
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    await waitFor(() =>
      expect(screen.getByTestId('profile-two-factor-error').props.children).toBe('That code is not right.')
    )
  })

  it('leaves a stale sign-in to the fetch underneath, which sends it to prove it is them', async () => {
    mockActivateTotp.mockResolvedValue({
      data: undefined,
      error: { status: 401, data: { flows: [{ id: 'reauthenticate' }] } },
    })
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    expect(mockActivateTotp).toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.queryByTestId('profile-two-factor-error')).toBeNull()
  })

  it('holds the button while turning it on, and clears an earlier refusal', async () => {
    mockActivateTotp.mockResolvedValueOnce({ data: undefined, error: { status: 400, errors: [] } })
    await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-code')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-error')).toBeTruthy())

    let resolve: (value: unknown) => void = () => undefined
    mockActivateTotp.mockReturnValue(new Promise((done) => (resolve = done)))
    // Not awaited: fireEvent's act() would wait on the held-open promise.
    fireEvent.press(screen.getByTestId('profile-two-factor-activate'))
    await waitFor(() => expect(screen.getByText('Turning on...')).toBeTruthy())
    expect(screen.queryByTestId('profile-two-factor-error')).toBeNull()
    expect(screen.getByTestId('profile-two-factor-activate').props.accessibilityState.disabled).toBe(true)
    resolve({ data: undefined, error: { status: 400, errors: [] } })
    await waitFor(() => expect(screen.getByText('Turn on')).toBeTruthy())
  })

  it('sends passkeys to their own screen where the device has them, and to the web where it has not', async () => {
    mockPasskeysSupported.mockReturnValue(true)
    const view = await render(<ProfileTwoFactor />)
    await waitFor(() => expect(screen.getByTestId('profile-two-factor-passkeys-link')).toBeTruthy())
    expect(screen.getByTestId('profile-two-factor-passkeys-link').props.accessibilityHint).toBe('/profile/passkeys')
    expect(screen.getByText('Passkeys')).toBeTruthy()
    expect(screen.queryByTestId('profile-two-factor-web-note')).toBeNull()
    await view.unmount()

    mockTotpSupported.mockReturnValue(false)
    await render(<ProfileTwoFactor />)
    expect(screen.queryByTestId('profile-two-factor-passkeys-link')).toBeNull()
    expect(screen.getByTestId('profile-two-factor-web-note')).toBeTruthy()
  })

  describe('once it is on', () => {
    beforeEach(() => mockTotpStatus.mockResolvedValue(SET_UP))

    it('says how many recovery codes are left, and nothing of them without any', async () => {
      mockAuthenticators.mockResolvedValue({
        data: { data: [{ type: 'totp' }, { type: 'recovery_codes', unused_code_count: 7, total_code_count: 10 }] },
      })
      const view = await render(<ProfileTwoFactor />)
      await waitFor(() =>
        expect(screen.getByTestId('profile-two-factor-codes-left').props.children).toBe('7 of 10 recovery codes left.')
      )
      await view.unmount()

      mockAuthenticators.mockResolvedValue({ data: undefined })
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-on')).toBeTruthy())
      expect(screen.queryByTestId('profile-two-factor-codes-left')).toBeNull()
    })

    it('generates new recovery codes, shows them, and counts them afresh', async () => {
      mockRegenerate.mockResolvedValue({ data: { status: 200, data: { unused_codes: ['cccc3333'] } } })
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-regenerate')).toBeTruthy())
      mockAuthenticators.mockResolvedValue({
        data: { data: [{ type: 'recovery_codes', unused_code_count: 1, total_code_count: 1 }] },
      })

      await fireEvent.press(screen.getByTestId('profile-two-factor-regenerate'))

      expect(screen.getByTestId('profile-two-factor-codes').props.children).toBe('cccc3333')
      expect(screen.getByTestId('profile-two-factor-codes-left').props.children).toBe('1 of 1 recovery codes left.')
      expect(screen.getByText('Generate new recovery codes')).toBeTruthy()
      expect(screen.getByText('Turn off')).toBeTruthy()
    })

    it('forgets the codes and the count it had once turned off, and shows what it reads afresh', async () => {
      mockAuthenticators.mockResolvedValue({
        data: { data: [{ type: 'recovery_codes', unused_code_count: 7, total_code_count: 10 }] },
      })
      mockRecoveryCodes.mockResolvedValue(CODES)
      mockDeactivateTotp.mockResolvedValue({ data: { status: 200 } })
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-codes-left')).toBeTruthy())
      await fireEvent.press(screen.getByTestId('profile-two-factor-show-codes'))
      expect(screen.getByTestId('profile-two-factor-codes')).toBeTruthy()
      let read: (value: unknown) => void = () => undefined
      mockTotpStatus.mockReturnValue(new Promise((settle) => (read = settle)))
      mockAuthenticators.mockResolvedValue({ data: undefined })

      // Not awaited: fireEvent's act() would wait on the pending read.
      fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))

      await waitFor(() => expect(screen.queryByTestId('profile-two-factor-on')).toBeNull())
      // Still on by another's hand, say: what it shows is only what it reads now.
      read(SET_UP)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-show-codes')).toBeTruthy())
      await waitFor(() => expect(mockAuthenticators).toHaveBeenCalledTimes(2))
      expect(screen.queryByTestId('profile-two-factor-codes')).toBeNull()
      expect(screen.queryByTestId('profile-two-factor-codes-left')).toBeNull()
    })

    it('turns the app off and offers setting one up again, with a fresh key', async () => {
      mockDeactivateTotp.mockResolvedValue({ data: { status: 200 } })
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-deactivate')).toBeTruthy())
      mockTotpStatus.mockResolvedValue(NOT_SET_UP)

      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))

      await waitFor(() =>
        expect(screen.getByTestId('profile-two-factor-secret').props.children).toBe('JBSWY3DPEHPK3PXP')
      )
      expect(screen.queryByTestId('profile-two-factor-on')).toBeNull()
    })

    it('says nothing to a stale sign-in, either way: the fetch underneath sends it to prove it is them', async () => {
      const stale = { data: undefined, error: { status: 401, data: { flows: [{ id: 'reauthenticate' }] } } }
      mockDeactivateTotp.mockResolvedValue(stale)
      mockRegenerate.mockResolvedValue(stale)
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-deactivate')).toBeTruthy())

      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      await fireEvent.press(screen.getByTestId('profile-two-factor-regenerate'))

      expect(mockDeactivateTotp).toHaveBeenCalled()
      expect(mockRegenerate).toHaveBeenCalled()
      expect(mockPush).not.toHaveBeenCalled()
      expect(screen.queryByTestId('profile-two-factor-change-error')).toBeNull()
    })

    it("says why it could not, or that it couldn't, in each case's own words", async () => {
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-deactivate')).toBeTruthy())

      mockDeactivateTotp.mockResolvedValueOnce({
        data: undefined,
        error: { status: 400, errors: [{ message: 'No.' }] },
      })
      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      expect(screen.getByTestId('profile-two-factor-change-error').props.children).toBe('No.')

      mockDeactivateTotp.mockResolvedValueOnce({ data: undefined, error: undefined })
      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      expect(screen.getByTestId('profile-two-factor-change-error').props.children).toBe(
        'Could not remove the authenticator app.'
      )

      mockDeactivateTotp.mockResolvedValueOnce({ data: undefined, error: { status: 400, errors: [] } })
      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      expect(screen.getByTestId('profile-two-factor-change-error').props.children).toBe(
        'Could not remove the authenticator app.'
      )

      mockRegenerate.mockResolvedValueOnce({ data: undefined, error: undefined })
      await fireEvent.press(screen.getByTestId('profile-two-factor-regenerate'))
      expect(screen.getByTestId('profile-two-factor-change-error').props.children).toBe(
        'Could not generate new recovery codes.'
      )
    })

    it('clears an earlier refusal while another change is out', async () => {
      mockDeactivateTotp.mockResolvedValueOnce({ data: undefined, error: undefined })
      mockDeactivateTotp.mockReturnValueOnce(new Promise(() => undefined))
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-deactivate')).toBeTruthy())
      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      expect(screen.getByTestId('profile-two-factor-change-error')).toBeTruthy()

      // Not awaited: fireEvent's act() would wait on the never-resolving promise.
      fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))

      await waitFor(() => expect(screen.queryByTestId('profile-two-factor-change-error')).toBeNull())
    })

    it('holds both buttons while a change is out', async () => {
      mockRegenerate.mockReturnValue(new Promise(() => {}))
      await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-regenerate')).toBeTruthy())

      // Not awaited: fireEvent's act() would wait on the never-resolving promise.
      fireEvent.press(screen.getByTestId('profile-two-factor-regenerate'))

      await waitFor(() =>
        expect(screen.getByTestId('profile-two-factor-deactivate').props.accessibilityState.disabled).toBe(true)
      )
      expect(screen.getByTestId('profile-two-factor-regenerate').props.accessibilityState.disabled).toBe(true)
    })

    it('shows nothing it hears after the screen has gone, whether a count or a change', async () => {
      let counted: (value: unknown) => void = () => undefined
      mockAuthenticators.mockReturnValue(new Promise((settle) => (counted = settle)))
      let changed: (value: unknown) => void = () => undefined
      mockDeactivateTotp.mockReturnValue(new Promise((settle) => (changed = settle)))
      const view = await render(<ProfileTwoFactor />)
      await waitFor(() => expect(screen.getByTestId('profile-two-factor-deactivate')).toBeTruthy())
      // The press returns at once: the screen fires its change off without waiting on it.
      await fireEvent.press(screen.getByTestId('profile-two-factor-deactivate'))
      await view.unmount()
      counted({ data: { data: [{ type: 'recovery_codes', unused_code_count: 1, total_code_count: 1 }] } })
      // Done, which would read its status afresh were it still there.
      changed({ data: { status: 200 } })
      await new Promise((settle) => setTimeout(settle, 0))

      expect(mockTotpStatus).toHaveBeenCalledTimes(1)
      expect(mockPush).not.toHaveBeenCalled()
    })
  })
})

describe('ProfileTwoFactor requirement', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockTotpSupported.mockReturnValue(false)
    mockPasskeysSupported.mockReturnValue(false)
    mockForgetPush.mockResolvedValue(undefined)
  })

  it.each([
    ['policy', 'This site requires two-factor authentication for your account.'],
    ['setting', 'Two-factor authentication is required for your account.'],
  ])('says why it is required: %s', async (reason, why) => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason, has: false })
    await render(<ProfileTwoFactor />)
    expect(screen.getByTestId('profile-two-factor-required').props.children).toBe(why)
    expect(screen.getByTestId('profile-two-factor-required-when').props.children).toBe('It is required now.')
  })

  it('says from when, while that day is still ahead, and offers no sign-out', async () => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: '2027-06-01', reason: 'policy', has: false })
    await render(<ProfileTwoFactor />)
    expect(screen.getByTestId('profile-two-factor-required-when').props.children).toBe(
      'It will be required from June 1, 2027.'
    )
    expect(screen.queryByTestId('profile-two-factor-logout')).toBeNull()
  })

  it('says nothing of a requirement when there is none', async () => {
    mockSecondFactor.mockReturnValue({ required: false, required_from: null, reason: null, has: false })
    await render(<ProfileTwoFactor />)
    expect(screen.queryByTestId('profile-two-factor-required')).toBeNull()
    expect(screen.queryByTestId('profile-two-factor-required-when')).toBeNull()
  })

  it.each([
    ['even when the phone could not be forgotten', () => mockForgetPush.mockRejectedValue(new Error('refused'))],
    ['after forgetting the phone', () => mockForgetPush.mockResolvedValue(undefined)],
  ])('lets someone held here sign out, %s', async (_, arrange) => {
    arrange()
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason: 'policy', has: false })
    mockLogout.mockResolvedValue(undefined)
    await render(<ProfileTwoFactor />)
    expect(screen.getByText('Log out')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-two-factor-logout'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockForgetPush).toHaveBeenCalled()
    expect(mockLogout).toHaveBeenCalled()
  })
{%- if cookiecutter.offline != "excluded" %}

  it('stays signed in when they would rather keep what waits on this phone', async () => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason: 'policy', has: false })
    mockMaySignOut.mockResolvedValue(false)
    await render(<ProfileTwoFactor />)
    await fireEvent.press(screen.getByTestId('profile-two-factor-logout'))
    expect(mockForgetPush).not.toHaveBeenCalled()
    expect(mockLogout).not.toHaveBeenCalled()
    expect(mockForgetCopy).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('leaves for the login even when the copy could not be deleted', async () => {
    mockSecondFactor.mockReturnValue({ required: true, required_from: null, reason: 'policy', has: false })
    mockMaySignOut.mockResolvedValue(true)
    mockForgetCopy.mockRejectedValue(new Error('locked'))
    await render(<ProfileTwoFactor />)
    await fireEvent.press(screen.getByTestId('profile-two-factor-logout'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockForgetCopy).toHaveBeenCalledTimes(1)
  })
{%- endif %}
})
