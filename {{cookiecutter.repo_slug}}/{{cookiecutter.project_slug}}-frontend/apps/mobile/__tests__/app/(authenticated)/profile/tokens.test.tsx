import Tokens from '@/app/(authenticated)/profile/tokens'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockTokens = jest.fn()
const mockScopes = jest.fn()
const mockMake = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    personalAccessTokens: () => mockTokens(),
    personalAccessTokenScopes: () => mockScopes(),
    makePersonalAccessToken: (...args: unknown[]) => mockMake(...args),
    deletePersonalAccessToken: (...args: unknown[]) => mockDelete(...args),
  }),
}))

const NOW = Date.parse('2027-01-10T00:00:00Z')

const token = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  name: `Token ${id}`,
  scopes: [],
  expires_at: null,
  last_used_at: null,
  token: null,
  ...more,
})

const SCOPES = [
  { name: 'users:read', label: 'Read people' },
  { name: 'users:write', label: 'Change people' },
]

async function opened(tokens: unknown[] | undefined = [], scopes: unknown[] | undefined = SCOPES) {
  mockTokens.mockResolvedValue({ data: tokens ? { results: tokens } : undefined })
  mockScopes.mockResolvedValue({ data: scopes })
  const view = await render(<Tokens />)
  await waitFor(() => expect(mockScopes).toHaveBeenCalled())
  await waitFor(() => expect(screen.queryAllByTestId(/^token-t\d+$|^tokens-empty$/).length).toBeGreaterThan(0))
  return view
}

describe('Tokens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(Date, 'now').mockReturnValue(NOW)
  })
  afterEach(() => jest.restoreAllMocks())

  it('says there are none, and offers to make one', async () => {
    await opened()

    expect(screen.getByTestId('tokens-heading').props.children).toBe('Personal access tokens')
    expect(screen.getByTestId('tokens-empty').props.children).toBe('You have no tokens.')
    expect(screen.getByTestId('token-new')).toBeTruthy()
  })

  it('says nothing before the tokens are read, and none when they cannot be', async () => {
    mockTokens.mockReturnValue(new Promise(() => {}))
    mockScopes.mockResolvedValue({ data: [] })
    const view = await render(<Tokens />)
    expect(screen.queryByTestId('tokens-empty')).toBeNull()
    await view.unmount()

    await opened(null as never, null as never)
    expect(screen.getByTestId('tokens-empty')).toBeTruthy()
  })

  it('says what each token may do, when it stops and when it was last used', async () => {
    await opened([
      token('t1', {
        scopes: ['users:read', 'other'],
        expires_at: '2027-02-01T12:00:00Z',
        last_used_at: '2027-01-05T12:00:00Z',
      }),
      token('t2', { expires_at: '2027-01-01T12:00:00Z' }),
      token('t3', { scopes: null }),
    ])

    expect(screen.getByTestId('token-t1-scopes').props.children).toBe('Read people · other')
    expect(screen.getByTestId('token-t1-life').props.children.join('')).toBe(
      'Expires Feb 1, 2027 · Last used Jan 5, 2027'
    )
    expect(screen.getByTestId('token-t2-life').props.children.join('')).toBe('Expired Jan 1, 2027 · Never used')
    expect(screen.getByTestId('token-t2-scopes').props.children).toBe('Only what needs no permission')
    expect(screen.getByTestId('token-t3-life').props.children.join('')).toBe('Never expires · Never used')
    expect(screen.getByTestId('token-t3-scopes').props.children).toBe('Only what needs no permission')
  })

  it('makes a token with what was chosen, shows it once at the top of the list, and resets the form', async () => {
    await opened([token('t1')])
    mockMake.mockResolvedValue({ data: token('t9', { name: 'CI', token: 'pat_secret' }) })

    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.getByTestId('token-expiry-30').props.accessibilityState.selected).toBe(true)
    await fireEvent.changeText(screen.getByTestId('token-name'), '  CI  ')
    await fireEvent.press(screen.getByTestId('token-scope-users:read'))
    await fireEvent.press(screen.getByTestId('token-scope-users:write'))
    await fireEvent.press(screen.getByTestId('token-scope-users:write'))
    await fireEvent.press(screen.getByTestId('token-expiry-7'))
    await fireEvent.press(screen.getByTestId('token-submit'))

    const [sent, key] = mockMake.mock.calls[0]
    expect(sent).toEqual({ name: 'CI', scopes: ['users:read'], expires_at: '2027-01-17T00:00:00.000Z' })
    expect(key).toEqual(expect.any(String))
    expect(screen.getByTestId('token-issued-value').props.children).toBe('pat_secret')
    expect(screen.queryAllByTestId(/^token-t\d+$/).map((row) => row.props.testID)).toEqual(['token-t9', 'token-t1'])
    expect(screen.queryByTestId('token-form')).toBeNull()

    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.getByTestId('token-name').props.value).toBe('')
    expect(screen.getByTestId('token-scope-users:read').props.accessibilityState.selected).toBeFalsy()
    expect(screen.getByTestId('token-expiry-30').props.accessibilityState.selected).toBe(true)

    await fireEvent.press(screen.getByTestId('token-issued-done'))
    expect(screen.queryByTestId('token-issued')).toBeNull()
  })

  it('leaves the expiry out for a token that lasts as long as it may', async () => {
    await opened()
    mockMake.mockResolvedValue({ data: token('t9') })

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    await fireEvent.press(screen.getByTestId('token-expiry-lifetime'))
    await fireEvent.press(screen.getByTestId('token-submit'))

    expect(mockMake.mock.calls[0][0].expires_at).toBeUndefined()
  })

  it('asks for a name before sending anything', async () => {
    await opened()

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), '   ')
    await fireEvent.press(screen.getByTestId('token-submit'))

    expect(mockMake).not.toHaveBeenCalled()
    expect(screen.getByTestId('tokens-error').props.children).toBe('Give the token a name.')
  })

  it('sends a retry of the same token under the same key, and a different one under another', async () => {
    await opened()
    mockMake.mockResolvedValue({ data: undefined, error: undefined })

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    await fireEvent.press(screen.getByTestId('token-submit'))
    await fireEvent.press(screen.getByTestId('token-submit'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'Deploy')
    await fireEvent.press(screen.getByTestId('token-submit'))

    const keys = mockMake.mock.calls.map(([, key]) => key)
    expect(keys[0]).toBe(keys[1])
    expect(keys[2]).not.toBe(keys[0])
  })

  it('says why a token was not made, or that it could not be', async () => {
    await opened()
    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')

    mockMake.mockResolvedValueOnce({ data: undefined, error: { detail: 'Too many tokens.' } })
    await fireEvent.press(screen.getByTestId('token-submit'))
    expect(screen.getByTestId('tokens-error').props.children).toBe('Too many tokens.')

    mockMake.mockResolvedValueOnce({ data: undefined, error: undefined })
    await fireEvent.press(screen.getByTestId('token-submit'))
    expect(screen.getByTestId('tokens-error').props.children).toBe('Could not make the token.')
    expect(screen.getByTestId('token-form')).toBeTruthy()
  })

  it('holds the button while a token is being made', async () => {
    await opened()
    mockMake.mockReturnValue(new Promise(() => {}))

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('token-submit'))

    await waitFor(() => expect(screen.getByTestId('token-submit').props.accessibilityState.disabled).toBe(true))
  })

  it('puts the form away on cancel', async () => {
    await opened()

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.press(screen.getByTestId('token-cancel'))

    expect(screen.queryByTestId('token-form')).toBeNull()
  })

  it('deletes a token and drops it from the list, keyed by which one', async () => {
    await opened([token('t1'), token('t2')])
    mockDelete.mockResolvedValue({ response: new Response(null, { status: 204 }) })

    await fireEvent.press(screen.getByTestId('token-t1-delete'))

    expect(mockDelete).toHaveBeenCalledWith('t1', expect.any(String))
    expect(screen.queryByTestId('token-t1')).toBeNull()
    expect(screen.getByTestId('token-t2')).toBeTruthy()
  })

  it('keeps a token it could not delete, and says why', async () => {
    await opened([token('t1')])

    mockDelete.mockResolvedValueOnce({ error: { detail: 'Not yours.' }, response: new Response(null, { status: 403 }) })
    await fireEvent.press(screen.getByTestId('token-t1-delete'))
    expect(screen.getByTestId('tokens-error').props.children).toBe('Not yours.')

    mockDelete.mockResolvedValueOnce({ error: undefined, response: new Response(null, { status: 503 }) })
    await fireEvent.press(screen.getByTestId('token-t1-delete'))
    expect(screen.getByTestId('tokens-error').props.children).toBe('Could not delete the token.')
    expect(screen.getByTestId('token-t1')).toBeTruthy()
  })

  it('holds a token’s delete while it is being deleted', async () => {
    await opened([token('t1')])
    mockDelete.mockReturnValue(new Promise(() => {}))

    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('token-t1-delete'))

    await waitFor(() => expect(screen.getByTestId('token-t1-delete').props.accessibilityState.disabled).toBe(true))
  })

  it('shows nothing it hears after the screen has gone, whether the list, a token made or one deleted', async () => {
    let listed: (value: unknown) => void = () => undefined
    mockTokens.mockReturnValue(new Promise((settle) => (listed = settle)))
    mockScopes.mockResolvedValue({ data: [] })
    let view = await render(<Tokens />)
    await view.unmount()
    listed({ data: { results: [token('t1')] } })

    view = await opened([token('t1')])
    let made: (value: unknown) => void = () => undefined
    mockMake.mockReturnValue(new Promise((settle) => (made = settle)))
    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    // Not awaited: the answer stays out until the screen has gone.
    fireEvent.press(screen.getByTestId('token-submit'))
    await waitFor(() => expect(mockMake).toHaveBeenCalled())
    let deleted: (value: unknown) => void = () => undefined
    mockDelete.mockReturnValue(new Promise((settle) => (deleted = settle)))
    fireEvent.press(screen.getByTestId('token-t1-delete'))
    await waitFor(() => expect(mockDelete).toHaveBeenCalled())
    await view.unmount()
    made({ data: undefined })
    deleted({ response: new Response(null, { status: 503 }) })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('tokens-error')).toBeNull()
  })

  it('styles the screen, the heading and each token', async () => {
    await opened([token('t1')])

    expect(screen.getByTestId('tokens').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('tokens-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('token-t1').props.style).toEqual(look.row(LIGHT))
  })
})
