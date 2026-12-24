import { ProfilePhoto } from '@/components'

import { locked, secureStore, kept as store } from '../support/store'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { launchImageLibraryAsync } from 'expo-image-picker'
import fc from 'fast-check'

const picker = launchImageLibraryAsync as jest.Mock

const name = fc.stringMatching(/^[A-Z][a-z]{1,8}$/)
const person = fc.record(
  {
    id: fc.uuid(),
    email: fc.emailAddress(),
    username: fc.constantFrom(null, '', 'jane'),
    first_name: fc.oneof(fc.constant(''), name),
    last_name: fc.oneof(fc.constant(''), name),
  },
  { requiredKeys: ['id', 'email', 'username'] }
)

// Every answer to a change, and what the screen says to it; nothing for one that took.
const OUTCOMES = [
  ['kept', 200, undefined],
  ['too big', 400, 'That picture is too big: 10 MB at most.', { photo: [{ code: 'too_big' }] }],
  ['past nginx', 413, 'That picture is too big: 10 MB at most.'],
  [
    'too many pixels',
    400,
    'That picture has too many pixels. Save a smaller copy and pick that.',
    { photo: [{ code: 'too_many_pixels' }] },
  ],
  [
    'no picture',
    400,
    "That isn't a picture we can use. Pick a JPEG, PNG or WebP.",
    { photo: [{ code: 'not_an_image' }] },
  ],
  ['refused', 403, "Couldn't change your photo - try again.", {}],
  ['changed since', 412, 'Your details were changed somewhere else. Here they are now - try again.', 'current'],
  ['gone since', 412, "Couldn't change your photo - try again.", { current: null }],
] as const

describe('the profile photo', () => {
  beforeEach(() => {
    locked.current = false
    store.clear()
    store.set('session_token', 'token')
    picker.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///me.jpg' }] })
  })

  // One property per answer and act: drawn among them, some run would miss one.
  for (const [outcome, status, words, error] of OUTCOMES)
    for (const act of ['pick', 'remove'] as const)
      it(`is changed against the version read, or says why not: ${act}, ${outcome}`, async () => {
        await fc.assert(
          fc.asyncProperty(person, async (drawn) => {
            const me = { ...drawn, photo: `/v0/users/${drawn.id}/photo/?v=1` }
            const after = { ...me, photo: act === 'pick' ? `/v0/users/${drawn.id}/photo/?v=2` : null }
            const refused = error === 'current' ? { current: after } : (error ?? {})
            const body = status === 200 ? after : refused
            const asked: Request[] = []
            global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
              asked.push(new Request(input, init))
              return new Response(JSON.stringify(body), { status, headers: { ETag: '"next"' } })
            }) as unknown as typeof fetch
            const onSaved = jest.fn()
            const view = await render(<ProfilePhoto me={me as never} etag={'"read"'} onSaved={onSaved} />)

            const called = `${me.first_name ?? ''} ${me.last_name ?? ''}`.trim() || me.username || me.email
            const image = await screen.findByTestId('profile-photo-image')
            expect(image.props.accessibilityLabel).toBe(`Photo of ${called}`)
            expect(image.props.source.headers).toEqual({ 'X-Session-Token': 'token' })

            await fireEvent.press(screen.getByTestId(`profile-photo-${act}`))
            await waitFor(() => expect(asked).toHaveLength(1))
            expect([asked[0].method, new URL(asked[0].url).pathname]).toEqual([
              act === 'pick' ? 'PUT' : 'DELETE',
              '/v0/users/me/photo/',
            ])
            expect(asked[0].headers.get('If-Match')).toBe('"read"')
            await waitFor(() => expect(screen.queryByTestId('profile-photo-error')?.props.children).toBe(words))
            const handed = status === 200 || error === 'current'
            await waitFor(() => expect(onSaved.mock.calls).toEqual(handed ? [[after, '"next"']] : []))
            await view.unmount()
          }),
          { numRuns: 5 }
        )
      })

  it('loads none without a session, and sends nothing when nothing is picked', async () => {
    store.clear()
    picker.mockResolvedValue({ canceled: true, assets: null })
    await fc.assert(
      fc.asyncProperty(person, async (drawn) => {
        global.fetch = jest.fn() as unknown as typeof fetch
        const me = { ...drawn, photo: null }
        const view = await render(<ProfilePhoto me={me as never} etag={'"read"'} onSaved={jest.fn()} />)

        await fireEvent.press(screen.getByText('Add a photo'))

        expect(screen.queryByTestId('profile-photo-image')).toBeNull()
        expect(global.fetch).not.toHaveBeenCalled()
        await view.unmount()
      })
    )
  })

  it('shows none while the keychain is locked', async () => {
    locked.current = true
    const me = { id: 'u1', email: 'jane@example.test', photo: '/photo?v=1' }
    await render(<ProfilePhoto me={me as never} etag={'"read"'} onSaved={jest.fn()} />)

    expect(screen.queryByTestId('profile-photo-image')).toBeNull()
    expect(screen.getByTestId('profile-photo-remove')).toBeTruthy()
    locked.current = false
  })

  it('hands on nothing once the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(person, async (drawn) => {
        let answer: (response: Response) => void = () => undefined
        global.fetch = jest.fn(() => new Promise<Response>((settle) => (answer = settle))) as unknown as typeof fetch
        const onSaved = jest.fn()
        const me = { ...drawn, photo: '/photo?v=1' }
        const view = await render(<ProfilePhoto me={me as never} etag={'"read"'} onSaved={onSaved} />)
        // Not awaited: the answer stays out until the screen has gone.
        fireEvent.press(screen.getByTestId('profile-photo-remove'))
        await waitFor(() => expect(global.fetch).toHaveBeenCalled())
        await view.unmount()
        answer(new Response(JSON.stringify(me), { status: 200 }))
        await new Promise((settle) => setTimeout(settle, 0))

        expect(onSaved).not.toHaveBeenCalled()

        // Gone before the session was even read.
        let read: (token: string) => void = () => undefined
        secureStore.getItemAsync.mockReturnValueOnce(new Promise((settle) => (read = settle)))
        const early = await render(<ProfilePhoto me={me as never} etag={'"read"'} onSaved={onSaved} />)
        await early.unmount()
        read('token')
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('profile-photo-image')).toBeNull()
      })
    )
  })
})
