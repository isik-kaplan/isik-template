import WorkingOffline from '@/app/(authenticated)/profile/offline'
import { look, themeOf } from '@/theme'

import { ITEM, PROFILE, openCopy, server, startServer, stopServer } from '../../../../jest/offlineServer'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

jest.mock('expo-secure-store', () => jest.requireActual('../../../../jest/keychain').keychain)
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))

const NOTE = "Waiting: takes effect when you're online"
const READ = { read_at: '2026-11-01T00:00:00Z' }
const said = (testID: string) => screen.getByTestId(testID).props.children
const change = (act_: () => Promise<unknown>) => act(async () => void (await act_()))
const settled = () => act(() => new Promise((settle) => setTimeout(settle, 20)))

/** The screen over a copy that went offline, with what `make` changes in it. */
async function offlineWith(make: (copy: Awaited<ReturnType<typeof openCopy>>) => Promise<unknown>) {
  const copy = await openCopy()
  await change(() => copy.goOffline())
  await change(() => make(copy))
  await render(<WorkingOffline />)
  await settled()
  return copy
}

beforeEach(startServer)
afterEach(stopServer)

describe('working offline', () => {
  it('says it is not available without a copy', async () => {
    await render(<WorkingOffline />)
    expect(said('offline-heading')).toBe('Working offline')
    expect(said('offline-off')).toBe("This isn't available right now.")
    expect(screen.queryByTestId('offline-switch')).toBeNull()
    expect(screen.getByTestId('back-button')).toBeTruthy()
  })

  it('says how things are, and that nothing waits', async () => {
    await openCopy()
    await render(<WorkingOffline />)
    await settled()
    expect(said('offline-explained')).toMatch(/^Your notifications and your account details are kept on this phone/)
    expect(said('offline-mode')).toBe("You're online. What you change is sent right away.")
    expect(said('offline-switch-label')).toBe('Go offline')
    expect(said('offline-nothing')).toBe('Nothing is waiting.')
    for (const absent of ['offline-progress', 'offline-error', 'offline-cancel-hint', 'offline-off'])
      expect(screen.queryByTestId(absent)).toBeNull()
  })

  it('says nothing waits only once it has looked', async () => {
    const copy = await openCopy()
    jest.spyOn(copy, 'pendingCounts').mockReturnValue(new Promise(() => undefined))
    await render(<WorkingOffline />)
    await settled()
    expect(screen.queryByTestId('offline-nothing')).toBeNull()
  })

  it('goes offline and back, then sends what waited', async () => {
    const copy = await openCopy()
    await render(<WorkingOffline />)
    await fireEvent.press(screen.getByTestId('offline-switch'))
    await waitFor(() => expect(said('offline-switch-label')).toBe('Go back online'))
    expect(copy.status().mode).toBe('offline')
    expect(said('offline-mode')).toBe(
      "You're working offline. What you change stays on this phone until you go back online."
    )
    await change(() => copy.update('inbox', 'n1', READ))
    expect(server.rows.inbox[0].read_at).toBeNull()
    await fireEvent.press(screen.getByTestId('offline-switch'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    expect(copy.status().mode).toBe('online')
    expect(server.rows.inbox[0].read_at).toBe(READ.read_at)
    expect(screen.queryByTestId('offline-error')).toBeNull()
  })

  it('holds the switch shut and shows how far it is while coming back', async () => {
    const copy = await offlineWith((held) => held.update('inbox', 'n1', READ))
    let go: () => void = () => undefined
    const gate = new Promise<void>((open) => (go = open))
    const real = global.fetch
    global.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (String(args[0]).endsWith('/push')) await gate
      return real(...args)
    }) as typeof fetch
    fireEvent.press(screen.getByTestId('offline-switch'))
    await waitFor(() => expect(said('offline-progress')).toBe('Sending your changes: 0 of 1'))
    expect(screen.getByTestId('offline-switch').props.accessibilityState.disabled).toBe(true)
    await act(async () => go())
    await waitFor(() => expect(screen.queryByTestId('offline-progress')).toBeNull())
    await waitFor(() => expect(screen.getByTestId('offline-switch').props.accessibilityState.disabled).toBe(false))
    expect(copy.status().pending).toBe(0)
  })

  it('shows what it fetches', async () => {
    const copy = await openCopy()
    await render(<WorkingOffline />)
    const seen: unknown[] = []
    const stop = copy.subscribeProgress(() => {
      if (copy.progress()?.phase === 'pull') seen.push(copy.progress())
    })
    let go: () => void = () => undefined
    const gate = new Promise<void>((open) => (go = open))
    const real = global.fetch
    let pages = 0
    global.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (!String(args[0]).includes('/changes')) return real(...args)
      if (++pages === 1)
        return new Response(
          JSON.stringify({
            changes: [{ op: 'upsert', model: 'inbox', id: 'n2', etag: '"1"', data: { ...ITEM, id: 'n2' } }],
            cursor: 'c2',
            has_more: true,
          }),
          { status: 200 }
        )
      await gate
      return real(...args)
    }) as typeof fetch
    const syncing = copy.sync()
    await waitFor(() => expect(said('offline-progress')).toBe("Getting what's new: 1"))
    await act(async () => {
      go()
      await syncing
    })
    stop()
    expect(seen.length).toBeGreaterThan(0)
  })

  it('says so when it could not catch up, until the next press', async () => {
    const copy = await offlineWith(async () => undefined)
    server.reachable = false
    await fireEvent.press(screen.getByTestId('offline-switch'))
    await waitFor(() =>
      expect(said('offline-error')).toBe(
        "We couldn't bring everything up to date. We'll try again while you're online."
      )
    )
    expect(copy.status().mode).toBe('online')
    expect(screen.getByTestId('offline-switch').props.accessibilityState.disabled).toBe(false)
    await fireEvent.press(screen.getByTestId('offline-switch'))
    await waitFor(() => expect(copy.status().mode).toBe('offline'))
    expect(screen.queryByTestId('offline-error')).toBeNull()
  })
})

describe('what waits', () => {
  it('is listed with what it changes and when it takes effect', async () => {
    server.rows.inbox.push({ ...ITEM, id: 'n2', message: null })
    await offlineWith(async (copy) => {
      await copy.update('inbox', 'n1', READ)
      await copy.update('inbox', 'n2', READ)
      await copy.update('profile', 'u1', { first_name: 'Ada', last_name: '', username: 'ada' })
    })
    expect(said('offline-what-1')).toBe('Mark as read: A token was made')
    expect(said('offline-fields-1')).toBe('')
    expect(said('offline-what-2')).toBe('Mark as read: token_created')
    expect(said('offline-what-3')).toBe('Change your name')
    expect(said('offline-fields-3')).toBe('First name: Ada\nLast name: Not set\nUsername: ada')
    for (const seq of [1, 2, 3]) expect(said(`offline-note-${seq}`)).toBe(NOTE)
    expect(screen.getAllByText('Cancel')).toHaveLength(3)
    expect(said('offline-cancel-hint')).toMatch(/Cancelling only stops it from being sent again\.$/)
    expect(screen.queryByTestId('offline-nothing')).toBeNull()
    expect(screen.getByTestId('offline-waiting-1').props.style).toEqual(look.row(themeOf('light')))
    expect(screen.getByTestId('offline-waiting-1').children[0]).toMatchObject({ props: { style: { flex: 1 } } })
  })

  it('is cancelled, or said to be on its way already, until the next press', async () => {
    const copy = await offlineWith((held) => held.update('inbox', 'n1', READ))
    const discardPending = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    Object.assign(copy, { discardPending })
    await fireEvent.press(screen.getByTestId('offline-cancel-1'))
    await waitFor(() => expect(said('offline-error')).toBe("It's already being sent."))
    expect(discardPending).toHaveBeenCalledWith(1)
    await fireEvent.press(screen.getByTestId('offline-cancel-1'))
    await waitFor(() => expect(screen.queryByTestId('offline-error')).toBeNull())
  })
})

describe('a name also changed somewhere else', () => {
  async function inConflict() {
    const copy = await openCopy()
    const theirs = { ...PROFILE, first_name: 'Eve', last_name: 'Else' }
    server.refuse = () => ({ status: 412, etag: '"9"', current: theirs })
    await change(() => copy.update('profile', 'u1', { first_name: 'Ada' }))
    await change(() => copy.sync())
    server.refuse = () => undefined
    await render(<WorkingOffline />)
    await waitFor(() => expect(screen.getByTestId('offline-conflict-1')).toBeTruthy())
    return copy
  }

  it('shows both, and only as something to choose', async () => {
    await inConflict()
    expect(within(screen.getByTestId('offline-keep-1')).getByText('Keep yours')).toBeTruthy()
    expect(within(screen.getByTestId('offline-take-1')).getByText('Keep the other one')).toBeTruthy()
    expect(screen.getByText('This was changed somewhere else too. Which one do you want to keep?')).toBeTruthy()
    expect(said('offline-mine-1')).toBe('Yours\nFirst name: Ada')
    expect(said('offline-theirs-1')).toBe('The other one\nFirst name: Eve')
    expect(screen.queryByTestId('offline-waiting-1')).toBeNull()
    expect(screen.queryByTestId('offline-cancel-hint')).toBeNull()
    expect(screen.queryByTestId('offline-nothing')).toBeNull()
  })

  it('keeps theirs', async () => {
    const copy = await inConflict()
    await fireEvent.press(screen.getByTestId('offline-take-1'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    expect((await copy.get('profile', 'u1'))?.first_name).toBe('Eve')
  })

  it('keeps yours', async () => {
    const copy = await inConflict()
    await fireEvent.press(screen.getByTestId('offline-keep-1'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    expect((await copy.get('profile', 'u1'))?.first_name).toBe('Ada')
    expect(server.rows.profile[0].first_name).toBe('Ada')
  })

  it('takes a press too many without a word', async () => {
    const copy = await inConflict()
    await fireEvent.press(screen.getByTestId('offline-keep-1'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    // The row went as it was pressed again.
    jest.spyOn(copy, 'keepMine').mockRejectedValue(new Error('sync: entry 1 is not in conflict'))
    await screen.unmount()
    server.refuse = () => ({ status: 412, etag: '"10"', current: { ...PROFILE, first_name: 'Eve' } })
    await change(() => copy.update('profile', 'u1', { first_name: 'Joan' }))
    await change(() => copy.sync())
    await render(<WorkingOffline />)
    await waitFor(() => expect(screen.getByTestId('offline-keep-2')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('offline-keep-2'))
    await settled()
    expect(screen.getByTestId('offline-keep-2')).toBeTruthy()
  })
})

describe('a change not saved', () => {
  async function refused(errors: unknown, status = 400) {
    const copy = await openCopy()
    server.refuse = () => ({ status, errors })
    await change(() => copy.update('profile', 'u1', { username: 'ada' }))
    await change(() => copy.sync())
    server.refuse = () => undefined
    await render(<WorkingOffline />)
    await waitFor(() => expect(screen.getByTestId('offline-refused-1')).toBeTruthy())
    return copy
  }

  it.each([
    [{ username: ['Taken.'] }, 400, 'Not saved: Taken.'],
    [{ detail: 'Not yours.' }, 403, 'Not saved: Not yours.'],
    [null, 404, "Not saved: The change wasn't accepted."],
  ])('says why: %j', async (errors, status, why) => {
    await refused(errors, status)
    expect(said('offline-refused-why-1')).toBe(why)
    expect(said('offline-refused-what-1')).toBe('Change your name')
    expect(said('offline-refused-fields-1')).toBe('Username: ada')
    expect(within(screen.getByTestId('offline-retry-1')).getByText('Try again')).toBeTruthy()
    expect(within(screen.getByTestId('offline-discard-1')).getByText('Discard')).toBeTruthy()
    expect(screen.queryByTestId('offline-nothing')).toBeNull()
  })

  it('is listed beside what waits, before the phone was read for its words', async () => {
    const copy = await refused({ username: ['Taken.'] })
    await screen.unmount()
    await change(() => copy.goOffline())
    await change(() => copy.update('inbox', 'n1', READ))
    jest.spyOn(copy, 'query').mockReturnValue(new Promise(() => undefined))
    await render(<WorkingOffline />)
    await waitFor(() => expect(said('offline-what-2')).toBe('Mark a notification as read'))
    expect(screen.getByTestId('offline-refused-1')).toBeTruthy()
    expect(screen.queryByTestId('offline-nothing')).toBeNull()
  })

  it('is tried again', async () => {
    await refused({ username: ['Taken.'] })
    await fireEvent.press(screen.getByTestId('offline-retry-1'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    expect(server.rows.profile[0].username).toBe('ada')
  })

  it('is discarded', async () => {
    const copy = await refused({ username: ['Taken.'] })
    await fireEvent.press(screen.getByTestId('offline-discard-1'))
    await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
    expect((await copy.get('profile', 'u1'))?.username).toBe('jane')
  })

  it('says a notification that went meanwhile is no longer there', async () => {
    const copy = await openCopy()
    await change(() => copy.update('inbox', 'n1', READ))
    const real = global.fetch
    global.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (String(args[0]).endsWith('/push')) return new Response('{}', { status: 503 })
      if (!String(args[0]).includes('/changes')) return real(...args)
      const gone = { changes: [{ op: 'delete', model: 'inbox', id: 'n1' }], cursor: 'c2', has_more: false }
      return new Response(JSON.stringify(gone), { status: 200 })
    }) as typeof fetch
    await change(() => copy.sync())
    await render(<WorkingOffline />)
    await waitFor(() => expect(said('offline-refused-why-1')).toBe("Not saved: It's no longer there."))
    expect(said('offline-refused-what-1')).toBe('Mark a notification as read')
  })
})
