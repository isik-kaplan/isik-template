import RegisteredApplication from '@/app/(authenticated)/profile/registered/[id]'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockBack = jest.fn()
let mockId = '7'
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useLocalSearchParams: () => ({ id: mockId }),
}))
const mockApi = {
  oauthApplication: jest.fn(),
  delegatableScopes: jest.fn(),
  updateOAuthApplication: jest.fn(),
  rotateOAuthApplicationSecret: jest.fn(),
  disableOAuthApplication: jest.fn(),
  restoreOAuthApplication: jest.fn(),
  deleteOAuthApplication: jest.fn(),
}
jest.mock('@/lib/api', () => ({ getApi: () => mockApi }))

const APPLICATION = {
  id: 7,
  name: 'Reader',
  description: 'Reads',
  client_id: 'the-client',
  client_type: 'confidential',
  authorization_grant_type: 'authorization-code',
  redirect_uris: ['https://a.test/back'],
  approval: 'approved',
  requested_scopes: ['users:read'],
  approved_scopes: ['users:read'],
}
const DEVICE = {
  client_type: 'public',
  authorization_grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  redirect_uris: [],
}
const PROVE = { 'X-Reauthentication-Required': '1' }

const stands = (more: Record<string, unknown> = {}, etag = '"v1"') =>
  mockApi.oauthApplication.mockResolvedValue({
    data: { ...APPLICATION, ...more },
    response: new Response(null, { headers: { ETag: etag } }),
  })
const answer = (status: number, body: object = {}, headers: Record<string, string> = {}) => ({
  ...body,
  response: new Response(null, { status, headers }),
})
const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const texts = () => screen.getAllByText(/./).map((node) => node.props.children)
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const type = (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text)
const disabled = (testID: string) => screen.getByTestId(testID).props.accessibilityState.disabled
const headers = (etag: string) => ({ 'If-Match': etag, 'Idempotency-Key': expect.any(String) })

async function opened(more: Record<string, unknown> = {}, etag?: string) {
  stands(more, etag)
  const view = await render(<RegisteredApplication />)
  await waitFor(() => expect(screen.getByTestId('registered-application')).toBeTruthy())
  return view
}

describe('RegisteredApplication', () => {
  beforeEach(() => {
    Object.values(mockApi).forEach((each) => each.mockReset())
    mockBack.mockReset()
    mockId = '7'
    mockApi.delegatableScopes.mockResolvedValue({ data: [{ name: 'users:read', label: 'Read people' }] })
  })

  it('says what it is and what it may ask for', async () => {
    await opened()
    expect(mockApi.oauthApplication).toHaveBeenCalledWith(7)
    expect(texts()).toEqual([
      'Back',
      'Reader',
      'Approved',
      'Client ID',
      'the-client',
      'How it signs people in',
      'Signs people in through their browser',
      'Approved to ask for',
      'Read people',
      'Name',
      'What it does',
      'Redirect URIs, one per line',
      'What it asks to do for the people who sign in',
      'Read people',
      'users:read',
      'Save',
      'Make a new secret for the same client ID. The old one stops working at once.',
      "Also sign everybody out of it, in case the old secret is in somebody else's hands",
      'Make a new secret',
      'Nobody can sign in with it while it is off, and everybody already signed in is signed out.',
      'Switch it off',
    ])
    const client = screen.getByTestId('registered-application-client-id')
    expect([client.props.children, client.props.selectable]).toEqual(['the-client', true])
    expect(said('registered-application-grant')).toBe('Signs people in through their browser')
    expect(said('registered-application-approved')).toBe('Read people')
    expect(said('registered-application-waiting')).toBeUndefined()
    expect(screen.getByTestId('application-name').props.value).toBe('Reader')
    expect(screen.getByTestId('application-description').props.value).toBe('Reads')
    expect(screen.getByTestId('application-redirect-uris').props.value).toBe('https://a.test/back')
    expect(screen.getByTestId('application-scope-users:read').props.accessibilityState.selected).toBe(true)
  })

  it('says what waits for a superuser, and that a device has nothing to return to or keep secret', async () => {
    await opened({ ...DEVICE, requested_scopes: ['users:read', 'other', 'last'], approved_scopes: ['last'] })
    expect(said('registered-application-waiting')).toBe(
      'Waiting for a superuser before it can ask for: Read people · other'
    )
    expect(said('registered-application-grant')).toBe('Shows a code to enter here, like a command line')
    expect(screen.queryByTestId('application-redirect-uris')).toBeNull()
    expect(screen.queryByTestId('application-rotate')).toBeNull()

    await type('application-name', 'Tool')
    mockApi.updateOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    await press('application-save')
    expect(said('application-saved')).toBe('Saved.')
  })

  it('offers nothing to ask for until it knows what there is', async () => {
    mockApi.delegatableScopes.mockReturnValue(new Promise(() => undefined))
    await opened()
    expect(screen.queryByText('What it asks to do for the people who sign in')).toBeNull()
  })

  it('reads the other one when it is opened in its place', async () => {
    const view = await opened()
    mockId = '8'
    await view.rerender(<RegisteredApplication />)
    await waitFor(() => expect(mockApi.oauthApplication).toHaveBeenLastCalledWith(8))
  })

  it('takes what the server leaves out as the ordinary kind that asks for nothing', async () => {
    mockApi.delegatableScopes.mockResolvedValue({})
    await opened({ authorization_grant_type: undefined, requested_scopes: undefined, approved_scopes: [] })
    expect(said('registered-application-grant')).toBe('Signs people in through their browser')
    expect(said('registered-application-approved')).toBe('Signing people in, nothing more')
    expect(said('registered-application-waiting')).toBeUndefined()
    expect(screen.queryByText('What it asks to do for the people who sign in')).toBeNull()
    await type('application-redirect-uris', '')
    await press('application-save')
    expect(said('registered-application-error')).toBe('Add at least one redirect URI.')
  })

  it.each([
    [{ detail: 'Not found.' }, 'Not found.'],
    [undefined, "The app couldn't be loaded. Try again in a moment."],
  ])('says why it is not shown: %j', async (error, why) => {
    mockApi.oauthApplication.mockResolvedValue({ error, response: new Response(null, { status: 404 }) })
    await render(<RegisteredApplication />)
    await waitFor(() => expect(said('registered-application-error')).toBe(why))
    expect(screen.queryByTestId('registered-application')).toBeNull()
  })

  it('saves only what was changed, against the version shown', async () => {
    await opened()
    expect(disabled('application-save')).toBe(true)
    await type('application-name', ' Reader 2 ')
    expect(disabled('application-save')).toBe(false)
    mockApi.updateOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    stands({ name: 'Reader 2' }, '"v2"')
    await press('application-save')

    expect(mockApi.updateOAuthApplication).toHaveBeenCalledWith(7, { name: 'Reader 2' }, headers('"v1"'))
    expect(said('application-saved')).toBe('Saved.')
    expect(said('registered-application-heading')).toBe('Reader 2')
    expect(disabled('application-save')).toBe(true)

    await type('application-description', ' More ')
    await type('application-redirect-uris', 'https://b.test \n')
    await press('application-scope-users:read')
    await press('application-save')
    expect(mockApi.updateOAuthApplication).toHaveBeenLastCalledWith(
      7,
      { description: 'More', redirect_uris: ['https://b.test'], requested_scopes: [] },
      headers('"v2"')
    )
  })

  it('saves the same thing again as another act, where the server names no version', async () => {
    await opened()
    mockApi.oauthApplication.mockResolvedValue({ data: APPLICATION, response: new Response(null) })
    mockApi.updateOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    for (const name of ['Other', 'Mine', 'Mine']) {
      await type('application-name', name)
      await press('application-save')
    }
    const [, first, again] = mockApi.updateOAuthApplication.mock.calls.map((call) => call[2]['Idempotency-Key'])
    expect(again).not.toBe(first)
  })

  it('sends nothing without a name, and says nothing was saved', async () => {
    await opened()
    await type('application-name', 'Reader 2')
    mockApi.updateOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    await press('application-save')
    expect(said('application-saved')).toBe('Saved.')
    await type('application-name', ' ')
    await press('application-save')
    expect(said('registered-application-error')).toBe('Give the app a name.')
    expect(said('application-saved')).toBeUndefined()
    expect(mockApi.updateOAuthApplication).toHaveBeenCalledTimes(1)
  })

  it('shows one changed elsewhere as it is now, with what was typed kept, and saves against that', async () => {
    await opened()
    await type('application-name', 'Mine')
    mockApi.updateOAuthApplication.mockResolvedValueOnce(answer(412))
    stands({ description: 'Theirs' }, '"v2"')
    await press('application-save')
    expect(said('registered-application-error')).toBe(
      'This app was changed somewhere else. Here it is now, with what you typed kept: check it and try again.'
    )
    expect(screen.getByTestId('application-name').props.value).toBe('Mine')
    expect(screen.getByTestId('application-description').props.value).toBe('Theirs')

    mockApi.updateOAuthApplication.mockResolvedValueOnce(answer(400, { error: { name: ['Too long.'] } }))
    await press('application-save')
    expect(mockApi.updateOAuthApplication).toHaveBeenLastCalledWith(7, { name: 'Mine' }, headers('"v2"'))
    expect(said('registered-application-error')).toBe('Too long.')

    mockApi.updateOAuthApplication.mockResolvedValueOnce(answer(503))
    await press('application-save')
    expect(said('registered-application-error')).toBe('Could not save the app.')
    const keys = mockApi.updateOAuthApplication.mock.calls.map((call) => call[2]['Idempotency-Key'])
    expect(keys[1]).toBe(keys[2])
    expect(keys[0]).not.toBe(keys[1])
  })

  it('has what was typed again after proving who it is, still against the version it was asked on', async () => {
    let view = await opened()
    await type('application-redirect-uris', 'https://b.test')
    await press('application-rotate-revoke')
    mockApi.updateOAuthApplication.mockResolvedValue(answer(403, { error: { detail: 'Prove it.' } }, PROVE))
    await press('application-save')
    await view.unmount()

    // Another one shows none of it.
    mockId = '8'
    view = await opened()
    expect(screen.getByTestId('application-redirect-uris').props.value).toBe('https://a.test/back')
    await view.unmount()

    mockId = '7'
    view = await opened({}, '"v2"')
    expect(screen.getByTestId('application-redirect-uris').props.value).toBe('https://b.test')
    expect(screen.getByTestId('application-rotate-revoke').props.accessibilityState.selected).toBe(true)
    mockApi.updateOAuthApplication.mockResolvedValue(answer(403, { error: { detail: 'No.' } }))
    await press('application-save')
    expect(mockApi.updateOAuthApplication.mock.calls[1][2]).toEqual(headers('"v1"'))
    expect(said('registered-application-error')).toBe('No.')
    await view.unmount()

    await opened()
    expect(screen.getByTestId('application-redirect-uris').props.value).toBe('https://a.test/back')
    expect(screen.getByTestId('application-rotate-revoke').props.accessibilityState.selected).toBe(false)
  })

  it('makes a new secret, shown once, signing everybody out only when asked to', async () => {
    await opened()
    expect(screen.queryByTestId('issued-secret-value')).toBeNull()
    mockApi.rotateOAuthApplicationSecret.mockResolvedValueOnce(answer(503))
    await press('application-rotate')
    expect(said('registered-application-error')).toBe('Could not make a new secret.')
    mockApi.rotateOAuthApplicationSecret.mockResolvedValue(answer(200, { data: { client_secret: 'hush' } }))
    await press('application-rotate')
    expect(said('issued-secret-value')).toBe('hush')
    expect(said('issued-secret-client-id')).toBe('the-client')
    expect(said('registered-application-error')).toBeUndefined()
    expect(mockApi.oauthApplication).toHaveBeenCalledTimes(2)

    await press('application-rotate')
    await press('application-rotate-revoke')
    await press('application-rotate')
    const calls = mockApi.rotateOAuthApplicationSecret.mock.calls
    expect(calls.map(([id, revoke]) => [id, revoke])).toEqual([
      [7, false],
      [7, false],
      [7, false],
      [7, true],
    ])
    // The one tried again is the same rotation; one asked for after it is another.
    expect(calls[0][2]).toBe(calls[1][2])
    expect(calls[2][2]).not.toBe(calls[1][2])
  })

  it('is switched off and on again', async () => {
    await opened()
    expect(said('application-standing')).toBe(
      'Nobody can sign in with it while it is off, and everybody already signed in is signed out.'
    )
    expect(screen.queryByTestId('application-restore')).toBeNull()
    expect(screen.queryByTestId('application-delete')).toBeNull()
    mockApi.disableOAuthApplication.mockResolvedValueOnce(answer(503))
    await press('application-disable')
    expect(said('registered-application-error')).toBe('Could not switch the app off.')
    expect(said('application-saved')).toBeUndefined()
    mockApi.disableOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    stands({ approval: 'disabled' })
    await press('application-disable')
    expect(said('registered-application-approval')).toBe('Switched off')
    expect(texts().slice(-3)).toEqual([
      'It is off. Switch it back on, or delete it for good.',
      'Switch it back on',
      'Delete it',
    ])
    expect(screen.queryByTestId('application-disable')).toBeNull()

    mockApi.restoreOAuthApplication.mockResolvedValueOnce(answer(503))
    await press('application-restore')
    expect(said('registered-application-error')).toBe('Could not switch the app back on.')
    mockApi.restoreOAuthApplication.mockResolvedValue(answer(200, { data: {} }))
    stands()
    await press('application-restore')
    expect(said('registered-application-approval')).toBe('Approved')

    // Each next time is an act of its own.
    await press('application-disable')
    stands({ approval: 'disabled' })
    await press('application-disable')
    await press('application-restore')
    const keysOf = (acted: jest.Mock) => acted.mock.calls.map(([id, key]) => (expect(id).toBe(7), key))
    const off = keysOf(mockApi.disableOAuthApplication)
    expect([off[0] === off[1], off[1] === off[2]]).toEqual([true, false])
    const on = keysOf(mockApi.restoreOAuthApplication)
    expect([on[0] === on[1], on[1] === on[2]]).toEqual([true, false])
  })

  it.each([
    ['pending', 'A superuser has to approve it before it can sign anybody in.'],
    ['withdrawn', 'A superuser withdrew it. Only a superuser can approve it again.'],
  ])('leaves one that is %s to a superuser', async (approval, why) => {
    await opened({ approval })
    expect(said('application-standing')).toBe(why)
    expect(screen.queryByTestId('application-disable')).toBeNull()
    expect(screen.queryByTestId('application-restore')).toBeNull()
  })

  it('is deleted once off, against the version shown, and leads back to the list', async () => {
    await opened({ approval: 'disabled' })
    mockApi.deleteOAuthApplication.mockResolvedValueOnce(answer(400, { error: { detail: 'Switch it off first.' } }))
    await press('application-delete')
    expect(said('registered-application-error')).toBe('Switch it off first.')
    mockApi.deleteOAuthApplication.mockResolvedValueOnce(answer(503))
    await press('application-delete')
    expect(said('registered-application-error')).toBe('Could not delete the app.')
    expect(mockBack).not.toHaveBeenCalled()
    mockApi.deleteOAuthApplication.mockResolvedValueOnce(answer(204))
    await press('application-delete')
    expect(mockApi.deleteOAuthApplication).toHaveBeenLastCalledWith(7, headers('"v1"'))
    expect(mockBack).toHaveBeenCalledTimes(1)
    const keys = mockApi.deleteOAuthApplication.mock.calls.map((call) => call[1]['Idempotency-Key'])
    expect(new Set(keys).size).toBe(1)
  })

  it('names no version it was given none of, holds every act while one is on its way, and goes nowhere once left', async () => {
    mockApi.oauthApplication.mockResolvedValue({
      data: { ...APPLICATION, approval: 'disabled' },
      response: new Response(null),
    })
    const view = await render(<RegisteredApplication />)
    await waitFor(() => expect(screen.getByTestId('application-delete')).toBeTruthy())
    await type('application-name', 'Mine')
    let settle: (value: unknown) => void = () => undefined
    mockApi.deleteOAuthApplication.mockReturnValue(new Promise((done) => (settle = done)))
    // Not awaited: the answer stays out until the screen has gone.
    press('application-delete')
    await waitFor(() => expect(disabled('application-delete')).toBe(true))
    expect(['application-save', 'application-rotate', 'application-restore'].map(disabled)).toEqual([true, true, true])
    expect(mockApi.deleteOAuthApplication.mock.calls[0][1]['If-Match']).not.toBe('"v1"')
    await view.unmount()
    settle(answer(204))
    await act(() => new Promise((done) => setTimeout(done, 0)))
    expect(mockBack).not.toHaveBeenCalled()
  })
})
