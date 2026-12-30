import Tokens from '@/app/(authenticated)/profile/tokens'
import { daysWithin } from '@/lib/usePersonalAccessTokens'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'
import { Alert } from 'react-native'

const LIGHT = themeOf('light')

const mockTokens = jest.fn()
const mockScopes = jest.fn()
const mockSettings = jest.fn()
const mockMake = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    personalAccessTokens: () => mockTokens(),
    personalAccessTokenScopes: () => mockScopes(),
    settings: () => mockSettings(),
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

/** Presses one's delete, and yes to what it asks. */
function confirmed(id: string) {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _hint, buttons) => buttons!.at(-1)!.onPress!())
  return fireEvent.press(screen.getByTestId(`token-${id}-delete`))
}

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

describe('daysWithin', () => {
  it.each([
    ['1', null, 1],
    [' 45 ', 45, 45],
    ['99999', undefined, 99999],
    ['46', 45, null],
    ['0', null, null],
    ['', null, null],
    ['-3', null, null],
    ['1.5', null, null],
    ['1 2', null, null],
    ['x7', null, null],
    ['7x', null, null],
    ['100000', null, null],
  ])('reads %j with a limit of %s as %s', (typed, longest, days) => {
    expect(daysWithin(typed, longest)).toBe(days)
  })
})

describe('Tokens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSettings.mockResolvedValue({ data: [{ name: 'token_lifetime_days', value: null }] })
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
    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.queryAllByTestId(/^token-scope-/)).toHaveLength(0)
  })

  it('shows no token and offers no permission before they are read, with an empty name to start', async () => {
    mockTokens.mockReturnValue(new Promise(() => {}))
    mockScopes.mockResolvedValue({ data: [] })
    await render(<Tokens />)
    await fireEvent.press(screen.getByTestId('token-new'))

    expect(screen.queryAllByTestId(/-details$/)).toHaveLength(0)
    expect(screen.queryAllByTestId(/^token-scope-/)).toHaveLength(0)
    expect(screen.getByTestId('token-name').props.value).toBe('')
  })

  it('words the hint, the form and each token', async () => {
    await opened([token('t1')])

    expect(
      screen.getByText(
        'A token lets a script or a command line call the API as you, with only what you give it. Keep it like a password.'
      )
    ).toBeTruthy()
    expect(screen.queryByTestId('tokens-empty')).toBeNull()
    expect(within(screen.getByTestId('token-t1-delete')).getByText('Delete')).toBeTruthy()
    expect(within(screen.getByTestId('token-new')).getByText('New token')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.getByTestId('token-name').props.placeholder).toBe('Name')
    expect(screen.getByTestId('token-name').props.accessibilityLabel).toBe('Name')
    expect(screen.getByText('What it may do')).toBeTruthy()
    expect(screen.getByText('Expires')).toBeTruthy()
    const expiries = {
      '7': 'In 7 days',
      '30': 'In 30 days',
      '90': 'In 90 days',
      '365': 'In a year',
      days: 'In a number of days',
      longest: 'Never',
    }
    for (const [each, label] of Object.entries(expiries)) {
      expect(within(screen.getByTestId(`token-expiry-${each}`)).getByText(label)).toBeTruthy()
    }
    expect(screen.getByTestId('token-expiry-7').props.accessibilityState.selected).toBeFalsy()
    expect(screen.getByTestId('token-submit-label').props.children).toBe('Make token')
    expect(within(screen.getByTestId('token-cancel')).getByText('Cancel')).toBeTruthy()
  })

  it('counts a token as expired from the very moment it expires', async () => {
    const noon = '2027-01-10T12:00:00Z'
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse(noon))
    await opened([token('t1', { expires_at: noon })])

    expect(screen.getByTestId('token-t1-life').props.children.join('')).toBe('Expired Jan 10, 2027 · Never used')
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
    await fireEvent.press(screen.getByTestId('token-issued-value-show'))
    expect(screen.getByTestId('token-issued-value').props.children).toBe('pat_secret')
    expect(screen.getByText('Copy your token now')).toBeTruthy()
    expect(
      screen.getByText('It is shown this once: only its checksum is kept. If you lose it, make another.')
    ).toBeTruthy()
    expect(within(screen.getByTestId('token-issued-done')).getByText('Done')).toBeTruthy()
    expect(screen.getByTestId('token-issued').props.style).toEqual({ gap: 8 })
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
    await fireEvent.press(screen.getByTestId('token-expiry-longest'))
    await fireEvent.press(screen.getByTestId('token-submit'))

    expect(mockMake.mock.calls[0][0].expires_at).toBeUndefined()
  })

  it.each([
    [undefined, ['7', '30', '90', '365', 'days', 'longest'], '30', 'As long as I may'],
    [45, ['7', '30', 'days', 'longest'], '30', 'In 45 days, the longest you may'],
    [30, ['7', 'days', 'longest'], 'longest', 'In 30 days, the longest you may'],
    [1, ['days', 'longest'], 'longest', 'In 1 day, the longest you may'],
  ])('offers what a limit of %s days leaves, and names it', async (limit, offered, chosen, longest) => {
    mockSettings.mockResolvedValue({
      data: limit && [
        { name: 'theme', value: 'dark' },
        { name: 'token_lifetime_days', value: limit },
      ],
    })
    await opened()
    await fireEvent.press(screen.getByTestId('token-new'))

    const each = screen.getAllByTestId(/^token-expiry-/)
    expect(each.map(({ props }) => props.testID)).toEqual(offered.map((one) => `token-expiry-${one}`))
    expect(each.filter(({ props }) => props.accessibilityState.selected).map(({ props }) => props.testID)).toEqual([
      `token-expiry-${chosen}`,
    ])
    expect(within(screen.getByTestId('token-expiry-longest')).getByText(longest)).toBeTruthy()
  })

  it('takes a number of days of their own, asked for only then and cleared once made', async () => {
    await opened()
    mockMake.mockResolvedValue({ data: token('t9') })
    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.queryByTestId('token-days')).toBeNull()
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    await fireEvent.press(screen.getByTestId('token-expiry-days'))
    const field = screen.getByTestId('token-days').props
    expect([field.placeholder, field.accessibilityLabel, field.inputMode, field.value]).toEqual([
      'Number of days',
      'Number of days',
      'numeric',
      '',
    ])

    await fireEvent.press(screen.getByTestId('token-submit'))
    expect(screen.getByTestId('tokens-error').props.children).toBe('Give a number of days.')
    expect(mockMake).not.toHaveBeenCalled()

    await fireEvent.changeText(screen.getByTestId('token-days'), ' 12 ')
    await fireEvent.press(screen.getByTestId('token-submit'))
    expect(mockMake.mock.calls[0][0].expires_at).toBe('2027-01-22T00:00:00.000Z')

    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.press(screen.getByTestId('token-expiry-days'))
    expect(screen.getByTestId('token-days').props.value).toBe('')
  })

  it('says how many days there may be, before sending more', async () => {
    mockSettings.mockResolvedValue({ data: [{ name: 'token_lifetime_days', value: 45 }] })
    await opened()
    await fireEvent.press(screen.getByTestId('token-new'))
    await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
    await fireEvent.press(screen.getByTestId('token-expiry-days'))
    await fireEvent.changeText(screen.getByTestId('token-days'), '46')
    await fireEvent.press(screen.getByTestId('token-submit'))

    expect(screen.getByTestId('tokens-error').props.children).toBe('Give a number of days, 45 at most.')
    expect(mockMake).not.toHaveBeenCalled()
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

  it('makes a second token like the first under a new key, with nothing chosen carried over', async () => {
    await opened()
    mockMake.mockResolvedValueOnce({ data: token('t8') }).mockResolvedValueOnce({ data: token('t9') })

    for (let made = 0; made < 2; made++) {
      await fireEvent.press(screen.getByTestId('token-new'))
      await fireEvent.changeText(screen.getByTestId('token-name'), 'CI')
      await fireEvent.press(screen.getByTestId('token-submit'))
    }

    const [[, first], [sent, second]] = mockMake.mock.calls
    expect(second).not.toBe(first)
    expect(sent.scopes).toEqual([])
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

    mockMake.mockResolvedValueOnce({ data: token('t9') })
    await fireEvent.press(screen.getByTestId('token-submit'))
    expect(screen.queryByTestId('tokens-error')).toBeNull()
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

  it('asks before deleting one, saying which, and keeps it when they would rather', async () => {
    await opened([token('t1')])
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})

    await fireEvent.press(screen.getByTestId('token-t1-delete'))

    const [title, hint, buttons] = alert.mock.calls[0]
    expect([title, hint]).toEqual([
      'Delete “Token t1”?',
      "Anything using it stops working at once. This can't be undone.",
    ])
    expect(buttons).toEqual([
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: expect.any(Function) },
    ])
    expect(mockDelete).not.toHaveBeenCalled()
  })

  it('deletes a token and drops it from the list, keyed by which one', async () => {
    await opened([token('t1'), token('t2')])
    mockDelete.mockResolvedValue({ response: new Response(null, { status: 204 }) })

    await confirmed('t1')

    expect(mockDelete).toHaveBeenCalledWith('t1', expect.any(String))
    expect(screen.queryByTestId('token-t1')).toBeNull()
    expect(screen.getByTestId('token-t2')).toBeTruthy()
  })

  it('keeps a token it could not delete, and says why', async () => {
    await opened([token('t1')])

    mockDelete.mockResolvedValueOnce({ error: { detail: 'Not yours.' }, response: new Response(null, { status: 403 }) })
    await confirmed('t1')
    expect(screen.getByTestId('tokens-error').props.children).toBe('Not yours.')

    mockDelete.mockResolvedValueOnce({ error: undefined, response: new Response(null, { status: 503 }) })
    await confirmed('t1')
    expect(screen.getByTestId('tokens-error').props.children).toBe('Could not delete the token.')
    expect(screen.getByTestId('token-t1')).toBeTruthy()

    mockDelete.mockResolvedValueOnce({ response: new Response(null, { status: 204 }) })
    await confirmed('t1')
    expect(screen.queryByTestId('tokens-error')).toBeNull()
  })

  it('holds a token’s delete while it is being deleted', async () => {
    await opened([token('t1')])
    mockDelete.mockReturnValue(new Promise(() => {}))

    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    void confirmed('t1')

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
    confirmed('t1')
    await waitFor(() => expect(mockDelete).toHaveBeenCalled())
    await view.unmount()
    made({ data: undefined })
    deleted({ response: new Response(null, { status: 503 }) })
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('tokens-error')).toBeNull()
  })

  it('styles the screen, the heading, the form and each token', async () => {
    await opened([token('t1')])

    expect(screen.getByTestId('tokens').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('tokens-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('token-t1').props.style).toEqual(look.row(LIGHT))
    expect(screen.getByTestId('token-t1-details').props.style).toEqual({ flex: 1, gap: 2 })

    await fireEvent.press(screen.getByTestId('token-new'))
    expect(screen.getByTestId('token-form').props.style).toEqual({ gap: 8 })
    for (const choices of ['token-scopes', 'token-expiries']) {
      expect(screen.getByTestId(choices).props.style).toEqual({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 })
    }
  })
})
