import AuthorizedApplications from '@/app/(authenticated)/profile/applications'
import { asked, sayingYes } from '@/jest/sayingYes'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockAuthorized = jest.fn()
const mockScopes = jest.fn()
const mockRevoke = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    authorizedApplications: () => mockAuthorized(),
    delegatableScopes: () => mockScopes(),
    revokeAuthorizedApplication: (...args: unknown[]) => mockRevoke(...args),
  }),
}))

const application = (id: number, more: Record<string, unknown> = {}) => ({
  id,
  name: `App ${id}`,
  scopes: ['openid', 'users:read'],
  granted_at: '2027-01-02T12:00:00Z',
  ...more,
})

async function opened(applications: unknown[] | undefined = [], scopes: unknown[] | undefined = []) {
  mockAuthorized.mockResolvedValue({ data: applications })
  mockScopes.mockResolvedValue({ data: scopes })
  const view = await render(<AuthorizedApplications />)
  await waitFor(() =>
    expect(screen.queryAllByTestId(/^application-\d+$|^authorized-applications-empty$/).length).toBeGreaterThan(0)
  )
  return view
}

describe('AuthorizedApplications', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    sayingYes()
  })

  it('says no app is let in, once it knows, and not before', async () => {
    mockAuthorized.mockReturnValue(new Promise(() => {}))
    mockScopes.mockResolvedValue({ data: [] })
    const view = await render(<AuthorizedApplications />)
    expect(screen.queryByTestId('authorized-applications-empty')).toBeNull()
    await view.unmount()

    await opened(null as never, null as never)
    expect(screen.getByTestId('authorized-applications-heading').props.children).toBe('Apps you let in')
    expect(screen.getByTestId('authorized-applications-empty').props.children).toBe('No app can see your account.')
  })

  it('says what each app may do, in words, and since when', async () => {
    await opened([application(1)], [{ name: 'users:read', label: 'Read people' }])

    expect(screen.getByText('App 1')).toBeTruthy()
    expect(screen.getByTestId('application-1-scopes').props.children).toBe('Know who you are · Read people')
    expect(screen.getByTestId('application-1-since').props.children).toBe('Since Jan 2, 2027')
    expect(screen.getByText('Each can act for you within the access you gave it, until you revoke it.')).toBeTruthy()
    expect(within(screen.getByTestId('application-1-revoke')).getByText('Remove access')).toBeTruthy()
    expect(screen.queryByTestId('authorized-applications-empty')).toBeNull()
  })

  it("takes an app's access away, keyed by which one, and drops it from the list", async () => {
    await opened([application(1), application(2)])
    mockRevoke.mockResolvedValue({ response: new Response(null, { status: 204 }) })

    await fireEvent.press(screen.getByTestId('application-1-revoke'))
    expect(asked()).toEqual([
      'Remove the access of “App 1”?',
      'It stops working with your account at once, until you let it in again.',
      'Remove access',
    ])

    expect(mockRevoke).toHaveBeenCalledWith(1, expect.any(String))
    expect(screen.queryByTestId('application-1')).toBeNull()
    expect(screen.getByTestId('application-2')).toBeTruthy()
  })

  it('keeps an app it could not take the access of, and says why', async () => {
    await opened([application(1)])

    mockRevoke.mockResolvedValueOnce({ error: { detail: 'Not yours.' }, response: new Response(null, { status: 403 }) })
    await fireEvent.press(screen.getByTestId('application-1-revoke'))
    expect(screen.getByTestId('authorized-applications-error').props.children).toBe('Not yours.')

    mockRevoke.mockResolvedValueOnce({ error: undefined, response: new Response(null, { status: 503 }) })
    await fireEvent.press(screen.getByTestId('application-1-revoke'))
    expect(screen.getByTestId('authorized-applications-error').props.children).toBe('Could not remove its access.')
    expect(screen.getByTestId('application-1')).toBeTruthy()

    mockRevoke.mockResolvedValueOnce({ response: new Response(null, { status: 204 }) })
    await fireEvent.press(screen.getByTestId('application-1-revoke'))
    expect(screen.queryByTestId('authorized-applications-error')).toBeNull()
  })

  it('holds the button while the access is being taken away', async () => {
    await opened([application(1)])
    mockRevoke.mockReturnValue(new Promise(() => {}))

    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('application-1-revoke'))

    await waitFor(() => expect(screen.getByTestId('application-1-revoke').props.accessibilityState.disabled).toBe(true))
  })

  it('shows nothing it hears after the screen has gone, whether the list or a revoke', async () => {
    let listed: (value: unknown) => void = () => undefined
    mockAuthorized.mockReturnValue(new Promise((settle) => (listed = settle)))
    mockScopes.mockResolvedValue({ data: [] })
    let view = await render(<AuthorizedApplications />)
    await view.unmount()
    listed({ data: [application(1)] })

    view = await opened([application(1)])
    let revoked: (value: unknown) => void = () => undefined
    mockRevoke.mockReturnValue(new Promise((settle) => (revoked = settle)))
    // Not awaited: the answer stays out until the screen has gone.
    fireEvent.press(screen.getByTestId('application-1-revoke'))
    await waitFor(() => expect(mockRevoke).toHaveBeenCalled())
    await view.unmount()
    revoked({ response: new Response(null, { status: 503 }) })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('authorized-applications-error')).toBeNull()
  })

  it('styles the screen, the heading and each app', async () => {
    await opened([application(1)])

    expect(screen.getByTestId('authorized-applications').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('authorized-applications-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('application-1').props.style).toEqual(look.row(LIGHT))
    expect(screen.getByTestId('application-1-details').props.style).toEqual({ flex: 1, gap: 2 })
  })
})
