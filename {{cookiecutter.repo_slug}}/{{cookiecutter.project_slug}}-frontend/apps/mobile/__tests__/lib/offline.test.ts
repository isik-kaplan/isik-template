import { cancelWaiting, forgetCopy, hadNoAnswer, keepCopy, maySignOut, useDeviceCopy } from '@/lib/offline'

import { keychain, stored } from '../../jest/keychain'
import {
  ITEM,
  PROFILE,
  deviceCopy,
  openCopy,
  refuseOnce,
  server,
  startServer,
  stopServer,
} from '../../jest/offlineServer'
import { createSQLiteAdapter } from '@isikk/core/sync'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import * as SQLite from 'expo-sqlite'
import { Alert, AppState } from 'react-native'

jest.mock('expo-secure-store', () => jest.requireActual('../../jest/keychain').keychain)

const DAY = 24 * 60 * 60 * 1000
const held = () => JSON.parse(stored.get('offline_copy') ?? 'null')
const keptFor = (days: number) => stored.set('offline_synced_at', String(Date.now() - days * DAY))
// The adapter's own options, before the mock above replaces what is made of them.
const [sqlite] = jest.mocked(createSQLiteAdapter).mock.calls[0]

beforeEach(startServer)
afterEach(async () => {
  jest.restoreAllMocks()
  await stopServer()
})

describe('keepCopy', () => {
  it("opens the person's copy, notes whose it is, and fills it as them", async () => {
    const copy = await openCopy()
    expect(held()).toEqual({ user: 'u1', days: 30, language: 'en', session: 'token-1' })
    expect(await copy.query('inbox')).toEqual([ITEM])
    expect(await copy.query('profile')).toEqual([PROFILE])
    const [changes] = server.asked.filter(({ path }) => path === '/v0/sync/changes')
    expect(changes.headers.get('X-Session-Token')).toBe('token-1')
    expect(changes.headers.get('Sync-Protocol')).toBe('1')
  })

  it('opens it at once on a start without internet, with what it held', async () => {
    const before = await openCopy()
    // As the app closing leaves it: open to nobody, and still on the phone.
    stored.set('session_token', 'somebody else')
    server.reachable = false
    await keepCopy()
    expect(await deviceCopy()).toBeNull()
    stored.set('session_token', 'token-1')
    await keepCopy()
    const after = await deviceCopy()
    expect(after).not.toBe(before)
    expect(await after?.query('inbox')).toEqual([ITEM])
  })

  it('keeps the one already open', async () => {
    const copy = await openCopy()
    await keepCopy()
    expect(await deviceCopy()).toBe(copy)
  })

  it('opens none while it is off, and deletes the one there', async () => {
    server.me = { id: 'u1', language: 'en', offline_days: null }
    await keepCopy()
    expect(await deviceCopy()).toBeNull()
    expect([...stored.keys()]).toEqual(['session_token'])

    server.me = { id: 'u1', language: 'en', offline_days: 30 }
    await openCopy()
    server.me = { id: 'u1', language: 'en', offline_days: null }
    await keepCopy()
    expect(await deviceCopy()).toBeNull()
    expect([...stored.keys()]).toEqual(['session_token'])
  })

  it("deletes a former person's, and shows it to nobody meanwhile", async () => {
    const former = await openCopy()
    await former.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
    stored.set('session_token', 'token-2')
    server.rows = { inbox: [], profile: [{ ...PROFILE, id: 'u2' }] }

    server.me = undefined
    await keepCopy()
    expect(await deviceCopy()).toBeNull()

    server.me = { id: 'u2', language: 'en', offline_days: 7 }
    const copy = await openCopy()
    expect(held()).toMatchObject({ user: 'u2', days: 7, session: 'token-2' })
    expect(await copy.query('profile')).toEqual([{ ...PROFILE, id: 'u2' }])

    // The former person again: nothing of theirs was left.
    stored.set('session_token', 'token-3')
    server.me = { id: 'u1', language: 'en', offline_days: 7 }
    server.sync = 503
    await keepCopy()
    expect(await (await deviceCopy())?.count('inbox')).toBe(0)
  })

  it('leaves everything alone when somebody signed out while it asked', async () => {
    const asking = keepCopy()
    const real = global.fetch
    global.fetch = (async (...args: Parameters<typeof fetch>) => {
      const answer = await real(...args)
      stored.delete('session_token')
      return answer
    }) as typeof fetch
    await asking
    expect(held()).toBeNull()
    expect(await deviceCopy()).toBeNull()
  })

  it('counts its days from the last time it was brought up to date', async () => {
    keptFor(29)
    const before = Date.now()
    await openCopy()
    await waitFor(() => expect(Number(stored.get('offline_synced_at'))).toBeGreaterThanOrEqual(before))
  })

  it('notes the time only when it was brought up to date', async () => {
    const copy = await openCopy()
    const noted = () => keychain.setItemAsync.mock.calls.filter(([key]) => key === 'offline_synced_at').length
    await waitFor(() => expect(stored.get('offline_synced_at')).toBe(String(copy.status().lastSyncedAt)))
    const before = noted()
    await copy.goOffline()
    expect(copy.status().mode).toBe('offline')
    expect(noted()).toBe(before)
  })

  it('counts a copy never filled from when it was first held', async () => {
    server.sync = 503
    const before = Date.now()
    await keepCopy()
    expect(Number(stored.get('offline_synced_at'))).toBeGreaterThanOrEqual(before)
  })

  it('deletes one past its days when there is still no internet, but not a day before', async () => {
    await openCopy()
    server.reachable = false
    keptFor(29)
    await keepCopy()
    expect(await deviceCopy()).not.toBeNull()
    keptFor(31)
    await keepCopy()
    expect(await deviceCopy()).toBeNull()
    expect(held()).toBeNull()
  })

  it('keeps one past its days while a change waits in it, and shows it', async () => {
    const copy = await openCopy()
    server.reachable = false
    await copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
    keptFor(31)
    await keepCopy()
    const after = await deviceCopy()
    expect(await after?.pendingEntries()).toHaveLength(1)
    expect(held()).not.toBeNull()
  })

  it('leaves one past its days that another session holds, and a phone with none, while there is no internet', async () => {
    server.reachable = false
    await expect(keepCopy()).resolves.toBeUndefined()

    server.reachable = true
    await openCopy()
    keptFor(31)
    stored.set('session_token', 'token-2')
    server.reachable = false
    await keepCopy()
    expect(held()).toMatchObject({ user: 'u1', session: 'token-1' })
  })

  it('does not delete one past its days on a refusal, nor show it', async () => {
    await openCopy()
    keptFor(31)
    server.me = undefined
    await keepCopy()
    expect(await deviceCopy()).toBeNull()
    expect(held()).not.toBeNull()
  })

  it('brings one past its days back online once the server answers, and not one within them', async () => {
    const copy = await openCopy()
    await copy.goOffline()
    await keepCopy()
    expect(copy.status().mode).toBe('offline')
    keptFor(31)
    await keepCopy()
    expect((await deviceCopy())?.status().mode).toBe('online')
  })

  it('goes on syncing once whoever was signed out is let in again', async () => {
    server.sync = 401
    const copy = await openCopy()
    expect(copy.status().paused).toBe('unauthorized')
    server.sync = 200
    const resume = jest.spyOn(copy, 'resume')
    await keepCopy()
    expect(copy.status().paused).toBeNull()
    await keepCopy()
    expect(resume).toHaveBeenCalledTimes(1)
  })

  it('fetches everything again in a language just chosen, once nothing waits', async () => {
    const copy = await openCopy()
    await copy.goOffline()
    await copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
    server.me = { id: 'u1', language: 'tr', offline_days: 30 }
    await keepCopy()
    expect(await deviceCopy()).toBe(copy)
    expect(held().language).toBe('en')

    await copy.goOnline()
    await copy.sync()
    server.rows.inbox = [{ ...ITEM, message: 'Bir anahtar' }]
    const after = await openCopy()
    expect(after).not.toBe(copy)
    expect(held().language).toBe('tr')
    expect(await after.query('inbox')).toEqual([{ ...ITEM, message: 'Bir anahtar' }])
  })

  it('takes a person who chose no language', async () => {
    server.me = { id: 'u1', offline_days: 30 }
    await keepCopy()
    expect(held().language).toBe('')
  })

  it('syncs again when the app comes back in front, until the copy is gone', async () => {
    const heard: ((state: string) => void)[] = []
    const removed = jest.fn()
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: (state: string) => void) => {
      heard.push(listener)
      return { remove: removed }
    }) as unknown as typeof AppState.addEventListener)
    await openCopy()
    expect(AppState.addEventListener).toHaveBeenLastCalledWith('change', expect.any(Function))
    const syncs = () => server.asked.filter(({ path }) => path === '/v0/sync/changes').length
    await new Promise((settle) => setTimeout(settle, 20))
    const before = syncs()
    heard[0]('background')
    await new Promise((settle) => setTimeout(settle, 20))
    expect(syncs()).toBe(before)
    heard[0]('active')
    await waitFor(() => expect(syncs()).toBeGreaterThan(before))
    await forgetCopy()
    expect(removed).toHaveBeenCalledTimes(1)
  })
})

describe('a change refused because it had already arrived', () => {
  const refusedBy = (current: object) => refuseOnce({ status: 412, etag: '"9"', current: { ...PROFILE, ...current } })

  it('goes through by itself', async () => {
    const copy = await openCopy()
    refusedBy({ first_name: 'Ada' })
    await copy.update('profile', 'u1', { first_name: 'Ada' })
    await copy.sync()
    await waitFor(async () => expect(await copy.pendingEntries()).toEqual([]))
    expect(copy.status().dead).toBe(0)
  })

  it('is left to the person when any of it differs', async () => {
    const copy = await openCopy()
    refusedBy({ first_name: 'Ada', last_name: 'Other' })
    await copy.update('profile', 'u1', { first_name: 'Ada', last_name: 'Mine' })
    await copy.sync()
    await new Promise((settle) => setTimeout(settle, 20))
    expect(await copy.pendingEntries({ state: 'conflict' })).toHaveLength(1)
  })
})

it('goes on when the phone would not note the time, or read what waits', async () => {
  const copy = await openCopy()
  keychain.setItemAsync.mockRejectedValueOnce(new Error('The keychain is locked'))
  await new Promise((settle) => setTimeout(settle, 5))
  await copy.sync()
  // Read twice after a change: by the shared package, then here.
  const full = new Error('The disk is full')
  jest.spyOn(copy, 'pendingEntries').mockRejectedValueOnce(full).mockRejectedValueOnce(full)
  await copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
  await copy.sync()
  expect(server.rows.inbox[0].read_at).toBe('2026-11-01T00:00:00Z')
})

describe('useDeviceCopy', () => {
  it('hears of the copy opening and going', async () => {
    const { result, unmount } = await renderHook(() => useDeviceCopy())
    expect(result.current).toBeNull()
    await act(() => keepCopy())
    expect(result.current).not.toBeNull()
    await act(() => forgetCopy())
    expect(result.current).toBeNull()
    await unmount()
  })
})

it('tells a screen that has gone nothing more', async () => {
  const subscribed = jest.spyOn(jest.requireActual<typeof import('react')>('react'), 'useSyncExternalStore')
  const { unmount } = await renderHook(() => useDeviceCopy())
  const [listen] = subscribed.mock.calls[0]
  const gone = jest.fn()
  const there = jest.fn()
  listen(gone)()
  const leave = listen(there)
  await act(() => keepCopy())
  expect(there).toHaveBeenCalled()
  expect(gone).not.toHaveBeenCalled()
  leave()
  await unmount()
})

describe('maySignOut', () => {
  const alert = () => jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)

  it('asks nothing without a copy, or with nothing waiting in it', async () => {
    const asked = alert()
    expect(await maySignOut()).toBe(true)
    await openCopy()
    expect(await maySignOut()).toBe(true)
    expect(asked).not.toHaveBeenCalled()
  })

  it.each([
    ['Stay logged in', 'cancel', false],
    ['Log out anyway', 'destructive', true],
  ])('asks first while a change waits: %s', async (text, style, goes) => {
    const asked = alert()
    const copy = await openCopy()
    await copy.goOffline()
    await copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
    await waitFor(() => expect(copy.status().pending).toBe(1))
    const answer = maySignOut()
    const [heading, body, buttons, options] = asked.mock.calls[0]
    expect(heading).toBe("Some changes haven't been sent")
    expect(body).toBe('Logging out deletes them from this phone. Go online first to keep them.')
    expect(options).toEqual({ cancelable: false })
    const button = buttons?.find((each) => each.text === text)
    expect(button?.style).toBe(style)
    button?.onPress?.()
    expect(await answer).toBe(goes)
  })

  it('asks for a refused change too', async () => {
    const asked = alert()
    const copy = await openCopy()
    server.refuse = () => ({ status: 400, errors: {} })
    await copy.update('inbox', 'n1', { read_at: '2026-11-01T00:00:00Z' })
    await copy.sync()
    await waitFor(() => expect(copy.status().dead).toBe(1))
    void maySignOut()
    expect(asked).toHaveBeenCalledTimes(1)

    // One of each: neither makes up for the other.
    await copy.goOffline()
    await copy.update('profile', 'u1', { first_name: 'Ada' })
    await waitFor(() => expect(copy.status()).toMatchObject({ pending: 1, dead: 1 }))
    void maySignOut()
    expect(asked).toHaveBeenCalledTimes(2)
  })
})

describe("the phone's database", () => {
  it('is deleted only once it is closed', async () => {
    const did: string[] = []
    let closed: () => void = () => undefined
    jest.mocked(SQLite.openDatabaseAsync).mockResolvedValue({
      closeAsync: () => new Promise<void>((settle) => (closed = settle)).then(() => void did.push('closed')),
    } as unknown as SQLite.SQLiteDatabase)
    jest.mocked(SQLite.deleteDatabaseAsync).mockImplementation(async () => void did.push('deleted'))
    const database = await sqlite.openDatabase('sync-u1')
    void database.close()
    const deleting = sqlite.deleteDatabase('sync-u1')
    await new Promise((settle) => setTimeout(settle, 0))
    expect(did).toEqual([])
    closed()
    await deleting
    expect(did).toEqual(['closed', 'deleted'])
    expect(SQLite.deleteDatabaseAsync).toHaveBeenCalledWith('sync-u1.db')
    expect(database.transaction).toEqual(expect.any(Function))
  })
})

it('hands a change to cancel to the copy', async () => {
  const discardPending = jest.fn(async () => true)
  expect(await cancelWaiting({ discardPending } as unknown as Parameters<typeof cancelWaiting>[0], 4)).toBe(true)
  expect(discardPending).toHaveBeenCalledWith(4)
})

it('takes only the status of no answer for one', () => {
  expect(hadNoAnswer(new Response(null, { status: 503 }))).toBe(true)
  expect(hadNoAnswer(new Response(null, { status: 500 }))).toBe(false)
})
