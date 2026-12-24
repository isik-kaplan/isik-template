import RegisterApplication from '@/app/(authenticated)/profile/registered/new'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { replace: (...args: unknown[]) => mockReplace(...args), back: jest.fn() } }))
const mockScopes = jest.fn()
const mockRegister = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    delegatableScopes: () => mockScopes(),
    registerOAuthApplication: (...args: unknown[]) => mockRegister(...args),
  }),
}))

const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code'
const SCOPES = [
  { name: 'users:read', label: 'Read people' },
  { name: 'features:read', label: 'Read features' },
]
const made = (more: Record<string, unknown>) => ({
  data: { id: 7, client_id: 'the-client', client_secret: null, ...more },
  response: new Response(null, { status: 201 }),
})
const refused = (status: number, error?: unknown, headers?: Record<string, string>) => ({
  error,
  response: new Response(null, { status, headers }),
})
const chosen = (testID: string) => screen.getByTestId(testID).props.accessibilityState.selected
const type = (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text)
const submit = () => fireEvent.press(screen.getByTestId('register-application-submit'))
const texts = () => screen.getAllByText(/./).map((node) => node.props.children)
const said = () => screen.queryByTestId('register-application-error')?.props.children

async function opened() {
  const view = await render(<RegisterApplication />)
  await waitFor(() => expect(screen.getByTestId('application-scope-users:read')).toBeTruthy())
  return view
}

describe('RegisterApplication', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockScopes.mockResolvedValue({ data: SCOPES })
  })

  it('registers what was typed, and shows the secret once before going on to it', async () => {
    await opened()
    expect(texts()).toEqual([
      'Back',
      'Register an app',
      'It can sign people in once it is approved, and only ever asks each of them first.',
      'How it signs people in',
      'Signs people in through their browser',
      'Shows a code to enter here, like a command line',
      'Kind',
      'A server, which keeps a secret',
      'A browser or mobile app',
      'Name',
      'What it does',
      'Redirect URIs, one per line',
      'What it asks to do for the people who sign in',
      'Read people',
      'users:read',
      'Read features',
      'features:read',
      'Register app',
    ])
    const fields = ['application-name', 'application-description', 'application-redirect-uris'].map(
      (testID) => screen.getByTestId(testID).props
    )
    expect(fields.map((field) => field.accessibilityLabel)).toEqual([
      'Name',
      'What it does',
      'Redirect URIs, one per line',
    ])
    expect([fields[2].autoCapitalize, fields[2].autoCorrect]).toEqual(['none', false])
    expect([chosen('application-grant-redirect'), chosen('application-grant-device')]).toEqual([true, false])
    expect([chosen('application-type-confidential'), chosen('application-type-public')]).toEqual([true, false])
    expect(screen.getByTestId('application-scope-users:read-name').props.children).toBe('users:read')
    expect(screen.queryByTestId('application-device-hint')).toBeNull()
    await type('application-name', ' Reader ')
    await type('application-description', ' Reads ')
    await type('application-redirect-uris', 'https://a.test/back\n')
    await fireEvent.press(screen.getByText('Read people'))
    await fireEvent.press(screen.getByText('Read features'))
    expect([chosen('application-scope-users:read'), chosen('application-scope-features:read')]).toEqual([true, true])

    mockRegister.mockResolvedValue(made({ client_secret: 'hush' }))
    await submit()

    expect(mockRegister).toHaveBeenCalledWith(
      {
        name: 'Reader',
        description: 'Reads',
        authorization_grant_type: 'authorization-code',
        client_type: 'confidential',
        redirect_uris: ['https://a.test/back'],
        requested_scopes: ['features:read', 'users:read'],
      },
      expect.any(String)
    )
    expect(texts()).toEqual([
      'Copy the client secret now',
      "Press and hold it to copy. It is shown this once. If it is lost, make a new one from the app's page.",
      'Client ID',
      'the-client',
      'Client secret',
      'hush',
      'I have copied it, go to the app',
    ])
    const secret = screen.getByTestId('issued-secret-value')
    expect([secret.props.children, secret.props.selectable]).toEqual(['hush', true])
    const client = screen.getByTestId('issued-secret-client-id')
    expect([client.props.children, client.props.selectable]).toEqual(['the-client', true])
    expect(screen.queryByTestId('back-button')).toBeNull()
    expect(mockReplace).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('I have copied it, go to the app'))
    expect(mockReplace).toHaveBeenCalledWith('/profile/registered/7')
  })

  it('asks for one thing less when it is pressed again', async () => {
    await opened()
    for (const name of ['users:read', 'features:read', 'users:read'])
      await fireEvent.press(screen.getByTestId(`application-scope-${name}`))
    expect([chosen('application-scope-users:read'), chosen('application-scope-features:read')]).toEqual([false, true])
  })

  it('offers nothing to ask for until it knows what there is', async () => {
    mockScopes.mockReturnValue(new Promise(() => undefined))
    await render(<RegisterApplication />)
    expect(screen.queryByText('What it asks to do for the people who sign in')).toBeNull()
  })

  it('goes straight on to a public one, which has no secret', async () => {
    await opened()
    await type('application-name', 'Reader')
    await type('application-redirect-uris', 'https://a.test/back')
    await fireEvent.press(screen.getByTestId('application-type-public'))
    expect([chosen('application-type-confidential'), chosen('application-type-public')]).toEqual([false, true])
    await fireEvent.press(screen.getByTestId('application-type-confidential'))
    expect(chosen('application-type-confidential')).toBe(true)
    await fireEvent.press(screen.getByTestId('application-type-public'))
    mockRegister.mockResolvedValue(made({}))
    await submit()

    expect(mockRegister.mock.calls[0][0].client_type).toBe('public')
    expect(mockReplace).toHaveBeenCalledWith('/profile/registered/7')
  })

  it('registers a device as public and sent back nowhere, whatever was typed before', async () => {
    await opened()
    await type('application-name', 'Tool')
    await type('application-redirect-uris', 'https://a.test/back')
    await fireEvent.press(screen.getByTestId('application-grant-device'))
    expect([chosen('application-grant-redirect'), chosen('application-grant-device')]).toEqual([false, true])
    expect(screen.getByTestId('application-device-hint').props.children).toBe(
      'It keeps no secret and is sent back nowhere, so there is nothing else to set.'
    )
    expect(screen.queryByTestId('application-redirect-uris')).toBeNull()
    expect(screen.queryByTestId('application-type-public')).toBeNull()
    mockRegister.mockResolvedValue(made({}))
    await submit()

    expect(mockRegister.mock.calls[0][0]).toEqual({
      name: 'Tool',
      description: '',
      authorization_grant_type: DEVICE,
      client_type: 'public',
      redirect_uris: [],
      requested_scopes: [],
    })
  })

  it('sends nothing without a name, or somewhere to return to', async () => {
    await opened()
    await submit()
    expect(said()).toBe('Give the app a name.')
    await type('application-name', 'Reader')
    await submit()
    expect(said()).toBe('Add at least one redirect URI.')
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('says why it was refused, and tries again under the same key', async () => {
    await opened()
    await type('application-name', 'Reader')
    await type('application-redirect-uris', 'ftp:')
    mockRegister.mockResolvedValueOnce(refused(400, { redirect_uris: ['Not allowed.'] }))
    await submit()
    expect(said()).toBe('Not allowed.')
    mockRegister.mockResolvedValueOnce(refused(503))
    await submit()
    expect(said()).toBe('Could not register the app.')
    expect(mockRegister.mock.calls[0][1]).toBe(mockRegister.mock.calls[1][1])

    // Asked while on its way: held, and the last refusal gone.
    mockRegister.mockReturnValue(new Promise(() => {}))
    submit()
    await waitFor(() =>
      expect(screen.getByTestId('register-application-submit').props.accessibilityState.disabled).toBe(true)
    )
    expect(said()).toBeUndefined()
  })

  it('has what was typed again after proving who it is, and only then', async () => {
    let view = await opened()
    await type('application-name', 'Reader')
    await type('application-redirect-uris', 'https://a.test/back')
    mockRegister.mockResolvedValueOnce(refused(403, { detail: 'Prove it.' }, { 'X-Reauthentication-Required': '1' }))
    await submit()
    await view.unmount()
    view = await opened()
    expect(screen.getByTestId('application-name').props.value).toBe('Reader')
    expect(screen.getByTestId('application-redirect-uris').props.value).toBe('https://a.test/back')

    mockRegister.mockResolvedValueOnce(refused(403, { detail: 'No.' }))
    await submit()
    expect(said()).toBe('No.')
    await view.unmount()
    await opened()
    expect(screen.getByTestId('application-name').props.value).toBe('')
  })

  it('asks for no more than signing in while the scopes cannot be read, and goes nowhere once left', async () => {
    mockScopes.mockResolvedValue({})
    const view = await render(<RegisterApplication />)
    expect(screen.queryByText('What it asks to do for the people who sign in')).toBeNull()
    await type('application-name', 'Reader')
    await type('application-redirect-uris', 'https://a.test/back')
    let answer: (value: unknown) => void = () => undefined
    mockRegister.mockReturnValue(new Promise((settle) => (answer = settle)))
    submit()
    await waitFor(() => expect(mockRegister).toHaveBeenCalled())
    await view.unmount()
    answer(made({}))
    await act(() => new Promise((settle) => setTimeout(settle, 0)))
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
