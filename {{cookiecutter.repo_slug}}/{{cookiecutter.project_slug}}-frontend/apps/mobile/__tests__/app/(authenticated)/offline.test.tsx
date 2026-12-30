import Notifications from '@/app/(authenticated)/notifications'
import ProfileDetails from '@/app/(authenticated)/profile/details'

import { keychain } from '../../../jest/keychain'
import {
  ITEM,
  PROFILE,
  deviceCopy,
  openCopy,
  refuseOnce,
  server,
  startServer,
  stopServer,
} from '../../../jest/offlineServer'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

jest.mock('expo-secure-store', () => jest.requireActual('../../../jest/keychain').keychain)
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return { router: { back: jest.fn() }, Link: ({ children }: { children: unknown }) => <Text>{children}</Text> }
})
// Two languages, so there is something to choose between whatever this build speaks.
jest.mock('@/lib/i18n', () => ({ ...jest.requireActual('@/lib/i18n'), offeredLanguages: () => ['en', 'tr'] }))

const NOTE = "Waiting: takes effect when you're online"
const said = (testID: string) => screen.getByTestId(testID).props.children
const isUnread = (id: string) => screen.getByTestId(`notification-title-${id}`).props.style.fontWeight === '600'
const change = (made: () => Promise<unknown>) => act(async () => void (await made()))
const settled = () => act(() => new Promise((settle) => setTimeout(settle, 20)))
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ETag: '"v1"' } })

/** Answers the screens' own requests, which the sync server doesn't; undefined leaves one without an answer. */
function answerWith(answer: (request: Request) => unknown) {
  const real = global.fetch
  const asked: string[] = []
  global.fetch = (async (...args: Parameters<typeof fetch>) => {
    const request = new Request(...args)
    if (request.url.includes('/v0/sync/')) return real(...args)
    if (request.url.includes('/v0/notifications/inbox/counts/')) return json({})
    asked.push(`${request.method} ${new URL(request.url).pathname}`)
    const body = await answer(request)
    if (body === undefined) throw new TypeError('Network request failed')
    return body instanceof Response ? body : json(body)
  }) as typeof fetch
  return asked
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'full_with_optional_username'
  startServer()
})
afterEach(async () => {
  delete process.env.EXPO_PUBLIC_NAME_REQUIREMENT
  await stopServer()
})

describe('the notifications without internet', () => {
  it('come from the phone newest first, and are marked read there', async () => {
    server.rows.inbox.push({ ...ITEM, id: 'n2', created_at: '2026-10-31T00:00:00Z' })
    const copy = await openCopy()
    server.reachable = false
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-n1')).toBeTruthy())
    expect(screen.getAllByTestId(/^notification-title-/).map((row) => row.props.testID)).toEqual([
      'notification-title-n2',
      'notification-title-n1',
    ])
    expect(screen.queryByTestId('notification-waiting-n1')).toBeNull()

    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await waitFor(() => expect(said('notification-waiting-n1')).toBe(NOTE))
    expect(isUnread('n1')).toBe(false)
    expect(screen.queryByTestId('notification-waiting-n2')).toBeNull()
    const [entry] = await copy.pendingEntries()
    expect(Date.parse(entry.body?.read_at as string)).toBeGreaterThan(Date.now() - 60_000)
    expect(server.asked.filter(({ path }) => path.endsWith('/read/'))).toEqual([])

    await fireEvent.press(screen.getByTestId('notifications-read-all'))
    await waitFor(() => expect(said('notification-waiting-n2')).toBe(NOTE))
    expect(screen.queryByTestId('notifications-read-all')).toBeNull()
    expect(server.asked.filter(({ path }) => path.endsWith('/read-all/'))).toEqual([])
  })

  it('shows the newest hundred, and older ones when asked', async () => {
    server.rows.inbox = Array.from({ length: 201 }, (_, at) => ({
      ...ITEM,
      id: `m${at}`,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, at)).toISOString(),
    }))
    await openCopy()
    server.reachable = false
    await render(<Notifications />)
    await waitFor(() => expect(screen.getAllByTestId(/^notification-title-/)).toHaveLength(100))
    expect(screen.queryByTestId('notification-m0')).toBeNull()

    await fireEvent.press(screen.getByTestId('notifications-older'))
    await waitFor(() => expect(screen.getAllByTestId(/^notification-title-/)).toHaveLength(200))
    await fireEvent.press(screen.getByTestId('notifications-older'))
    await waitFor(() => expect(screen.getByTestId('notification-m0')).toBeTruthy())
    expect(screen.getAllByTestId(/^notification-title-/)).toHaveLength(201)
    expect(screen.queryByTestId('notifications-older')).toBeNull()
  })

  it('says nothing is there only once the phone was read', async () => {
    server.rows.inbox = []
    await openCopy()
    server.reachable = false
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-empty')).toBeTruthy())
  })

  it('are narrowed there to the topics and days chosen', async () => {
    await openCopy()
    answerWith(() => undefined)
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notifications-filters-types'))

    await fireEvent.press(screen.getByTestId('notifications-filters-other'))
    await waitFor(() => expect(said('notifications-empty')).toBe('Nothing here.'))
    expect(said('notifications-narrowed-found')).toBe('0 found')
    await fireEvent.press(screen.getByTestId('notifications-filters-security'))
    await waitFor(() => expect(screen.getByTestId('notification-n1')).toBeTruthy())
    expect(said('notifications-narrowed-found')).toBe('1 found')

    // Today, which has none.
    await fireEvent.press(screen.getByTestId('notifications-filters-first'))
    const days = screen.getAllByTestId(/^notifications-filters-calendar-\d{4}-\d\d-\d\d$/)
    await fireEvent.press(days.filter(({ props }) => !props.accessibilityState.disabled).at(-1)!)
    await waitFor(() => expect(said('notifications-empty')).toBe('Nothing here.'))
  })

  it.each([
    ['notification-press-n1', 'POST /v0/notifications/inbox/n1/read/'],
    ['notifications-read-all', 'POST /v0/notifications/inbox/read-all/'],
  ])('are marked on the phone when %s got no answer', async (button, asks) => {
    const copy = await openCopy()
    const asked = answerWith((request) => (request.method === 'GET' ? { results: [ITEM] } : undefined))
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId(button)).toBeTruthy())
    server.sync = 503
    await fireEvent.press(screen.getByTestId(button))
    await waitFor(() => expect(said('notification-waiting-n1')).toBe(NOTE))
    expect(asked).toEqual(['GET /v0/notifications/inbox/', asks])
    expect(await copy.pendingEntries()).toHaveLength(1)
  })

  it('are not marked on the phone when the server refused', async () => {
    const copy = await openCopy()
    answerWith((request) => (request.method === 'GET' ? { results: [ITEM] } : new Response('{}', { status: 403 })))
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-press-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await settled()
    expect(isUnread('n1')).toBe(true)
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('offer nothing to mark before the first answer', async () => {
    answerWith(() => new Promise(() => undefined))
    await render(<Notifications />)
    await settled()
    expect(screen.queryByTestId('notifications-read-all')).toBeNull()
  })

  it('stay unread when the phone holds no such one', async () => {
    server.rows.inbox = []
    const copy = await openCopy()
    answerWith((request) => (request.method === 'GET' ? { results: [ITEM] } : undefined))
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-press-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await settled()
    expect(isUnread('n1')).toBe(true)
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('stay unread without a copy at all', async () => {
    answerWith((request) => (request.method === 'GET' ? { results: [ITEM] } : undefined))
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-press-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await settled()
    expect(isUnread('n1')).toBe(true)
  })
})

describe('the notifications online', () => {
  it("are the server's, and marked there", async () => {
    const copy = await openCopy()
    const read = { ...ITEM, message: 'From the server', read_at: '2026-11-01T00:00:00Z' }
    answerWith((request) => (request.method === 'GET' ? { results: [{ ...read, read_at: null }] } : read))
    await render(<Notifications />)
    await waitFor(() => expect(said('notification-title-n1')).toBe('From the server'))
    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await waitFor(() => expect(isUnread('n1')).toBe(false))
    expect(screen.queryByTestId('notification-waiting-n1')).toBeNull()
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('come from the phone while offline by choice, or while one waits, and go on doing so once it is sent', async () => {
    const copy = await openCopy()
    await change(() => copy.goOffline())
    answerWith(() => ({ results: [{ ...ITEM, message: 'From the server' }] }))
    await render(<Notifications />)
    await waitFor(() => expect(said('notification-title-n1')).toBe('A token was made'))
    await screen.unmount()

    server.sync = 503
    await change(() => copy.goOnline())
    await change(() => copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' }))
    await render(<Notifications />)
    await waitFor(() => expect(said('notification-waiting-n1')).toBe(NOTE))
    server.sync = 200
    await change(() => copy.sync())
    await waitFor(() => expect(screen.queryByTestId('notification-waiting-n1')).toBeNull())
    expect(said('notification-title-n1')).toBe('A token was made')
  })
})

describe('the account details without internet', () => {
  async function rename(first: string, last = PROFILE.last_name) {
    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.changeText(screen.getByTestId('first-name-input'), first)
    await fireEvent.changeText(screen.getByTestId('last-name-input'), last)
    await fireEvent.press(screen.getByTestId('profile-details-save'))
  }

  it('come from the phone, where the names alone can change, and only those that did', async () => {
    const copy = await openCopy()
    server.reachable = false
    await render(<ProfileDetails />)
    await waitFor(() => expect(said('profile-details-email')).toBe(PROFILE.email))
    expect(said('profile-details-username')).toBe('jane')
    expect(screen.queryByTestId('profile-details-language-row')).toBeNull()
    expect(screen.queryByTestId('profile-details-waiting')).toBeNull()

    await rename('Ada')
    await waitFor(() => expect(said('profile-details-waiting')).toBe(NOTE))
    await waitFor(() => expect(said('profile-details-first-name')).toBe('Ada'))
    expect((await copy.pendingEntries()).map(({ body }) => body)).toEqual([{ first_name: 'Ada' }])
    expect(server.asked.filter(({ method }) => method === 'PATCH')).toEqual([])
  })

  it('puts nothing aside when no name differs', async () => {
    const copy = await openCopy()
    server.reachable = false
    await render(<ProfileDetails />)
    await waitFor(() => expect(said('profile-details-email')).toBe(PROFILE.email))
    await rename('Jane')
    await waitFor(() => expect(screen.getByTestId('profile-details-edit')).toBeTruthy())
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('keeps on the phone a save that got no answer', async () => {
    const copy = await openCopy()
    server.sync = 503
    answerWith((request) => (request.method === 'GET' ? { ...PROFILE, offline_days: 30 } : undefined))
    await render(<ProfileDetails />)
    await waitFor(() => expect(screen.getByTestId('profile-details-language-row')).toBeTruthy())
    await rename('Ada')
    await waitFor(() => expect(said('profile-details-waiting')).toBe(NOTE))
    expect(screen.queryByTestId('profile-details-error')).toBeNull()
    expect(await copy.pendingEntries()).toHaveLength(1)
  })

  it('says so when it could not be kept either, with a copy or without', async () => {
    const copy = await openCopy()
    server.reachable = false
    await render(<ProfileDetails />)
    await waitFor(() => expect(said('profile-details-email')).toBe(PROFILE.email))
    jest.spyOn(copy, 'update').mockRejectedValue(new Error('The disk is full'))
    await rename('Ada')
    await waitFor(() => expect(said('profile-details-error')).toBe('Could not save your details.'))
    expect(screen.getByTestId('first-name-input').props.value).toBe('Ada')
    await screen.unmount()

    server.reachable = true
    await stopServer()
    answerWith((request) => (request.method === 'GET' ? PROFILE : undefined))
    await render(<ProfileDetails />)
    await waitFor(() => expect(screen.getByTestId('profile-details-edit')).toBeTruthy())
    await rename('Ada')
    await waitFor(() => expect(said('profile-details-error')).toBe('Could not save your details.'))
  })

  it('does not wait on the phone for a language', async () => {
    const copy = await openCopy()
    answerWith((request) => (request.method === 'GET' ? { ...PROFILE, offline_days: 30 } : undefined))
    await render(<ProfileDetails />)
    await waitFor(() => expect(screen.getByTestId('language-tr')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('language-tr'))
    await waitFor(() => expect(said('profile-details-error')).toBe('Could not save your details.'))
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('says a name also changed elsewhere is to be chosen', async () => {
    const copy = await openCopy()
    refuseOnce({ status: 412, etag: '"9"', current: { ...PROFILE, first_name: 'Eve' } })
    await change(() => copy.update('profile', 'u1', { first_name: 'Ada' }))
    await change(() => copy.sync())
    await render(<ProfileDetails />)
    await waitFor(() =>
      expect(said('profile-details-waiting')).toBe(
        'Also changed somewhere else. Choose which one to keep on the Working offline page.'
      )
    )
  })
})

it('fetches the copy again after another language was chosen, and shrugs when it cannot', async () => {
  const before = await openCopy()
  let locked = false
  answerWith(async (request) => {
    if (request.method !== 'PATCH') return { ...PROFILE, language: 'tr', offline_days: 30 }
    if (locked) keychain.getItemAsync.mockRejectedValueOnce(new Error('The keychain is locked'))
    return { ...PROFILE, language: 'tr' }
  })
  const view = await render(<ProfileDetails />)
  await waitFor(() => expect(view.getByTestId('language-tr')).toBeTruthy())
  await fireEvent.press(view.getByTestId('language-tr'))
  await settled()
  const after = await deviceCopy()
  expect(after).not.toBeNull()
  expect(after).not.toBe(before)

  locked = true
  const again = await render(<ProfileDetails />)
  await waitFor(() => expect(again.getByTestId('language-tr')).toBeTruthy())
  await fireEvent.press(again.getByTestId('language-tr'))
  await settled()
  expect(await deviceCopy()).toBe(after)
})

it('shows the details once the phone was read, already offline by choice', async () => {
  const copy = await openCopy()
  await change(() => copy.goOffline())
  answerWith(() => undefined)
  await render(<ProfileDetails />)
  await waitFor(() => expect(said('profile-details-email')).toBe(PROFILE.email))
})
