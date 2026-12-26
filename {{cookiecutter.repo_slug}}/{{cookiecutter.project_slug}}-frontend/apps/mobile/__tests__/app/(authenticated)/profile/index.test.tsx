import Profile from '@/app/(authenticated)/profile/index'
import { ThemeProvider } from '@/theme'

import { fireEvent, render, screen } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() } }))
const mockTotpSupported = jest.fn(() => true)
jest.mock('@/lib/secondFactor', () => ({ useTotpSupported: () => mockTotpSupported() }))
const ON = { selfDeletion: true{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn: true{% endif %} }
const mockSwitches = jest.fn(() => ON)
jest.mock('@/lib/serverSwitches', () => ({ useServerSwitches: () => mockSwitches() }))
{%- if cookiecutter.data_export != "excluded" %}
const mockDataExport = jest.fn(() => true)
jest.mock('@/lib/useDataExport', () => ({ useDataExportOffered: () => mockDataExport() }))
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
const mockCopy = jest.fn<object | null, []>(() => null)
jest.mock('@/lib/offline', () => ({ useDeviceCopy: () => mockCopy() }))
{%- endif %}

describe('Profile', () => {
  beforeEach(() => jest.clearAllMocks())

  it('shows the heading', async () => {
    await render(<Profile />)
    expect(screen.getByTestId('profile-heading').props.children).toBe('Profile')
  })

  it.each([
    ['profile-details-link', '/profile/details', 'Account details'],
    ['profile-emails-link', '/profile/emails', 'Email addresses'],
{%- if cookiecutter.phone != "excluded" %}
    ['profile-phone-link', '/profile/phone', 'Phone number'],
{%- endif %}
    ['profile-password-link', '/profile/password', 'Change password'],
{%- if cookiecutter.social_login != "excluded" %}
    ['profile-connections-link', '/profile/connections', 'Connected accounts'],
{%- endif %}
    ['profile-two-factor-link', '/profile/two-factor', 'Two-factor authentication'],
    ['profile-sessions-link', '/profile/sessions', 'Active sessions'],
    ['profile-whats-new-link', '/profile/whats-new', "What's new"],
{%- if cookiecutter.data_export != "excluded" %}
    ['profile-data-export-link', '/profile/data-export', 'Download my data'],
{%- endif %}
    ['profile-delete-link', '/profile/delete', 'Delete account'],
  ])('shows the right label for %s and navigates to %s', async (testID, href, label) => {
    await render(<Profile />)
    expect(screen.getByText(label)).toBeTruthy()
    await fireEvent.press(screen.getByTestId(testID))
    expect(mockPush).toHaveBeenCalledWith(href)
  })
})

describe('Profile without two-factor', () => {
  beforeEach(() => mockTotpSupported.mockReturnValue(false))
  afterEach(() => mockTotpSupported.mockReturnValue(true))

  it('offers no two-factor setup when allauth supports no authenticator app', async () => {
    await render(<Profile />)

    expect(screen.queryByTestId('profile-two-factor-link')).toBeNull()
    expect(screen.getByTestId('profile-sessions-link')).toBeTruthy()
  })
})

describe('Profile without self-deletion', () => {
  beforeEach(() => mockSwitches.mockReturnValue({ ...ON, selfDeletion: false }))
  afterEach(() => mockSwitches.mockReturnValue(ON))

  it('offers no way to delete the account', async () => {
    await render(<Profile />)

    expect(screen.queryByTestId('profile-delete-link')).toBeNull()
    expect(screen.getByTestId('profile-sessions-link')).toBeTruthy()
  })
})
{%- if cookiecutter.data_export != "excluded" %}

describe('Profile without a copy of their data to show', () => {
  beforeEach(() => mockDataExport.mockReturnValue(false))
  afterEach(() => mockDataExport.mockReturnValue(true))

  it('leads to none', async () => {
    await render(<Profile />)

    expect(screen.queryByTestId('profile-data-export-link')).toBeNull()
    expect(screen.getByTestId('profile-delete-link')).toBeTruthy()
  })
})
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}

describe('Profile with personal access tokens', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED
  })

  it('offers none while they are off, and them while they are on', async () => {
    process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED = 'false'
    await render(<Profile />)
    expect(screen.queryByTestId('profile-tokens-link')).toBeNull()
    expect(screen.getByTestId('profile-sessions-link')).toBeTruthy()

    process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED = 'true'
    await render(<Profile />)
    expect(screen.getByTestId('profile-tokens-link')).toBeTruthy()
  })
})
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}

describe('Profile while the server lets no app in', () => {
  beforeEach(() => mockSwitches.mockReturnValue({ ...ON, applicationsOn: false }))
  afterEach(() => mockSwitches.mockReturnValue(ON))

  it('lists no apps let in, and does while it does', async () => {
    await render(<Profile />)
    expect(screen.queryByTestId('profile-applications-link')).toBeNull()
    expect(screen.queryByTestId('profile-registered-link')).toBeNull()
    expect(screen.queryByTestId('profile-device-link')).toBeNull()
    expect(screen.getByTestId('profile-sessions-link')).toBeTruthy()

    mockSwitches.mockReturnValue(ON)
    await render(<Profile />)
    await fireEvent.press(screen.getByTestId('profile-applications-link'))
    expect(mockPush).toHaveBeenCalledWith('/profile/applications')
    await fireEvent.press(screen.getByText('Your apps'))
    expect(mockPush).toHaveBeenLastCalledWith('/profile/registered')
    await fireEvent.press(screen.getByText('Connect a device'))
    expect(mockPush).toHaveBeenLastCalledWith('/profile/device')
  })
})
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}

describe('Profile membership', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_BILLING_ENABLED
  })

  it('offers membership while billing is on, and opens it', async () => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'true'
    await render(<Profile />)

    await fireEvent.press(screen.getByText('Membership'))
    expect(mockPush).toHaveBeenCalledWith('/profile/membership')
  })

  it('offers none while billing is off', async () => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'false'
    await render(<Profile />)

    expect(screen.queryByTestId('profile-membership-link')).toBeNull()
  })
})
{%- endif %}

describe('Profile appearance', () => {
  it('offers the phone, light and dark, marks the one in use and hands on a new choice', async () => {
    const choose = jest.fn()
    await render(
      <ThemeProvider appearance="dark" choose={choose}>
        <Profile />
      </ThemeProvider>
    )
    expect(screen.getByText('Appearance')).toBeTruthy()
    const selected = ['system', 'light', 'dark'].map(
      (each) => screen.getByTestId(`appearance-${each}`).props.accessibilityState.selected
    )
    expect(selected).toEqual([false, false, true])
    expect(['System', 'Light', 'Dark'].every((label) => screen.queryByText(label))).toBe(true)
    await fireEvent.press(screen.getByTestId('appearance-system'))
    expect(choose).toHaveBeenCalledWith('system')
    expect(screen.getByTestId('appearance-choices').props.style).toEqual({ flexDirection: 'row', gap: 12 })
  })
})

{%- if cookiecutter.social_login != "excluded" %}

describe('Profile without passwords', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'true'
  })
  afterEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
  })

  it('offers no password to change', async () => {
    await render(<Profile />)

    expect(screen.queryByTestId('profile-password-link')).toBeNull()
    expect(screen.getByTestId('profile-emails-link')).toBeTruthy()
  })
})
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

describe('Profile with social login switched off', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'false'
  })
  afterEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
  })

  it('offers no connected accounts to manage', async () => {
    await render(<Profile />)

    expect(screen.queryByTestId('profile-connections-link')).toBeNull()
    expect(screen.getByTestId('profile-sessions-link')).toBeTruthy()
  })
})
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}

describe('Profile and working offline', () => {
  afterEach(() => mockCopy.mockReturnValue(null))

  it('leads to it only while this phone holds a copy', async () => {
    const view = await render(<Profile />)
    expect(screen.queryByTestId('profile-offline-link')).toBeNull()
    await view.unmount()
    mockCopy.mockReturnValue({})
    await render(<Profile />)
    expect(screen.getByText('Working offline')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-offline-link'))
    expect(mockPush).toHaveBeenCalledWith('/profile/offline')
  })
})
{%- endif %}
