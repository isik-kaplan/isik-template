import AuthenticatedLayout from '@/app/(authenticated)/_layout'
import Home from '@/app/(authenticated)/home'
import Notifications from '@/app/(authenticated)/notifications'
import DeleteAccount from '@/app/(authenticated)/profile/delete'
import ProfileDetails from '@/app/(authenticated)/profile/details'
import ProfileMenu from '@/app/(authenticated)/profile/index'
import WorkingOffline from '@/app/(authenticated)/profile/offline'
import TwoFactor from '@/app/(authenticated)/profile/two-factor'
import { leaveThisPhone } from '@/lib/ageGate'

import { text } from '../../support/backend'
import { forgetNavigation, navigation } from '../../support/navigation'
import { json, ok, slug } from '../../support/signedIn/server'
import { cleared, openNow, quiet, signedInWithCopy, syncBackend } from '../../support/signedIn/sync'
import { kept, locked, secureStore } from '../../support/store'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Alert, AppState } from 'react-native'

// Two languages, so there is something to choose between whatever this build speaks.
jest.mock('@/lib/i18n', () => ({
  __esModule: true,
  ...jest.requireActual('@/lib/i18n'),
  offeredLanguages: () => ['en', 'tr'],
}))

const WAITING = "Waiting: takes effect when you're online"
const READ_AT = '2027-01-01T00:00:00.000Z'
const JANE = {
  id: 'jane',
  email: 'jane@example.test',
  username: null,
  first_name: 'Jane',
  last_name: '',
  language: 'en',
}
const LABELS = { first_name: 'First name', last_name: 'Last name', username: 'Username' }

const content = (testID: string) => screen.getByTestId(testID).props.children
const doing = (make: () => Promise<unknown>) => act(async () => void (await make()))

const inbox = fc.uniqueArray(
  fc.record({
    id: fc.uuid(),
    user: fc.constant('jane'),
    kind: slug,
    title: fc.constant(null),
    topic: fc.constantFrom('security', 'other'),
    message: fc.option(text, { nil: null }),
    read_at: fc.constantFrom(null, READ_AT),
    created_at: fc.integer({ min: 0, max: 9999 }).map((minute) => new Date(minute * 60_000).toISOString()),
  }),
  { selector: ({ created_at }) => created_at, minLength: 1, maxLength: 4 }
)
const UNREAD = {
  id: 'n1',
  user: 'jane',
  kind: 'a_kind',
  title: null,
  topic: 'other',
  message: null,
  read_at: null,
  created_at: READ_AT,
}

const isUnread = (id: string) => screen.getByTestId(`notification-title-${id}`).props.style.fontWeight === '600'
/** Every row in sight: those of a folded day once it is opened. */
async function unfolded() {
  for (;;) {
    const [folded] = screen.queryAllByTestId(/^notification-unfold-/)
    if (!folded) return screen.queryAllByTestId(/^notification-title-/)
    await fireEvent.press(folded)
  }
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'full_with_optional_username'
})
afterEach(cleared)
afterAll(() => {
  delete process.env.EXPO_PUBLIC_NAME_REQUIREMENT
})

/** What makes the phone's copy lead: each has the same to show, and the same to do. */
const LED_BY = ['no internet', 'offline by choice'] as const

async function led(by: (typeof LED_BY)[number], tables: Parameters<typeof syncBackend>[0]) {
  const backend = syncBackend(tables)
  const copy = await signedInWithCopy(backend, 'jane')
  if (by === 'no internet') backend.down = true
  else await doing(() => copy.goOffline())
  return { backend, copy }
}

describe('the inbox kept on the phone', () => {
  it('is shown newest first, and reads there what is pressed, one or all', async () => {
    await fc.assert(
      fc.asyncProperty(inbox, fc.constantFrom(...LED_BY), fc.constantFrom('one', 'all'), async (rows, by, pressed) => {
        const { backend, copy } = await led(by, { inbox: rows, profile: [JANE] })
        const view = await render(<Notifications />)
        const newest = [...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        await waitFor(async () => expect(await unfolded()).toHaveLength(rows.length))
        await quiet()
        const unread = newest.filter(({ read_at }) => !read_at)
        expect((await unfolded()).map(({ props }) => props.children)).toEqual(
          [...unread, ...newest.filter(({ read_at }) => read_at)].map(({ message, kind }) => message ?? kind)
        )
        const marked = pressed === 'one' ? unread.slice(0, 1) : unread
        expect(!!screen.queryByTestId('notifications-read-all')).toBe(unread.length > 0)
        if (unread.length > 0) {
          await fireEvent.press(
            screen.getByTestId(pressed === 'one' ? `notification-press-${unread[0].id}` : 'notifications-read-all')
          )
          await waitFor(() => expect(screen.queryAllByTestId(/^notification-waiting-/)).toHaveLength(marked.length))
        }
        for (const { id } of marked) expect(content(`notification-waiting-${id}`)).toBe(WAITING)
        expect(new Set((await copy.pendingEntries()).map(({ id }) => id))).toEqual(new Set(marked.map(({ id }) => id)))
        expect(backend.calls.some(({ method, path }) => method === 'POST' && path.includes('inbox'))).toBe(false)
        await view.unmount()
      }),
      {
        examples: LED_BY.flatMap((by): [(typeof UNREAD)[], typeof by, 'one' | 'all'][] => [
          [[UNREAD], by, 'one'],
          [[UNREAD], by, 'all'],
          [[{ ...UNREAD, read_at: READ_AT as unknown as null }], by, 'one'],
        ]),
      }
    )
  })

  it('is narrowed there to the topic and the day chosen', async () => {
    await fc.assert(
      fc.asyncProperty(inbox, async (rows) => {
        const backend = syncBackend({ inbox: rows, profile: [JANE] })
        await signedInWithCopy(backend, 'jane')
        const answer = backend.answer
        const [{ topic }] = rows
        backend.answer = (call) => {
          if (call.path.startsWith('/v0/notifications/')) throw new TypeError('Network request failed')
          return answer(call)
        }
        const view = await render(<Notifications />)
        await waitFor(async () => expect(await unfolded()).toHaveLength(rows.length))
        await fireEvent.press(screen.getByTestId('notifications-filters-types'))
        await fireEvent.press(screen.getByTestId(`notifications-filters-${topic}`))
        const found = rows.filter((row) => row.topic === topic).length
        await waitFor(() => expect(screen.queryAllByTestId(/^notification-title-/)).toHaveLength(found))
        expect(content('notifications-narrowed-found')).toBe(`${found} found`)
        // None of them is from this month.
        await fireEvent.press(screen.getByTestId('notifications-filters-first'))
        const [first] = screen.getAllByTestId(/^notifications-filters-calendar-\d{4}-\d\d-01$/)
        await fireEvent.press(first)
        await waitFor(() => expect(screen.queryAllByTestId(/^notification-title-/)).toEqual([]))
        await view.unmount()
      })
    )
  })

  it('puts nothing aside for a press the server refused', async () => {
    const backend = syncBackend({ inbox: [UNREAD], profile: [JANE] })
    const copy = await signedInWithCopy(backend, 'jane')
    const answer = backend.answer
    backend.answer = (call) =>
      call.path === '/v0/notifications/inbox/' ? json(200, { results: [UNREAD] }) : answer(call)
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-press-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-press-n1'))
    await quiet()
    expect(isUnread('n1')).toBe(true)
    expect(await copy.pendingEntries()).toEqual([])
  })

  it('takes a press the server never answered, if it holds that one', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('one', 'all'), fc.boolean(), async (pressed, holds) => {
        const backend = syncBackend({ inbox: holds ? [UNREAD] : [], profile: [JANE] })
        const copy = await signedInWithCopy(backend, 'jane')
        const answer = backend.answer
        backend.busy = true
        backend.answer = (call) => {
          if (call.path === '/v0/notifications/inbox/') return json(200, { results: [UNREAD] })
          if (call.path.startsWith('/v0/notifications/')) throw new TypeError('Network request failed')
          return answer(call)
        }
        const view = await render(<Notifications />)
        await waitFor(() => expect(screen.getByTestId('notifications-read-all')).toBeTruthy())
        await fireEvent.press(
          screen.getByTestId(pressed === 'one' ? 'notification-press-n1' : 'notifications-read-all')
        )
        await quiet()
        expect(!!screen.queryByTestId('notification-waiting-n1')).toBe(holds)
        expect(isUnread('n1')).toBe(!holds)
        expect(await copy.pendingEntries()).toHaveLength(holds ? 1 : 0)
        await view.unmount()
      }),
      {
        examples: [
          ['one', true],
          ['one', false],
          ['all', true],
          ['all', false],
        ],
      }
    )
  })
})

describe('the account details kept on the phone', () => {
  const name = fc.constantFrom('', 'Jane', 'Ada')
  async function type(first: string, last: string) {
    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.changeText(screen.getByTestId('first-name-input'), first)
    await fireEvent.changeText(screen.getByTestId('last-name-input'), last)
    await fireEvent.press(screen.getByTestId('profile-details-save'))
    await quiet()
  }

  it('hold exactly the names that differ, and offer nothing that needs internet', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...LED_BY), name, name, async (by, first, last) => {
        const { copy } = await led(by, { inbox: [], profile: [JANE] })
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(content('profile-details-email')).toBe(JANE.email))
        await quiet()
        expect(screen.queryByTestId('profile-details-language-row')).toBeNull()
        await type(first, last)
        const change = { ...(first !== 'Jane' && { first_name: first }), ...(last !== '' && { last_name: last }) }
        const changed = Object.keys(change).length > 0
        expect((await copy.pendingEntries()).map(({ body }) => body)).toEqual(changed ? [change] : [])
        expect(content('profile-details-first-name')).toBe(first || 'Not set')
        expect(screen.queryByTestId('profile-details-waiting')?.props.children).toBe(changed ? WAITING : undefined)
        await view.unmount()
      }),
      {
        examples: [
          ['no internet', 'Jane', ''],
          ['no internet', 'Ada', ''],
        ],
      }
    )
  })

  it('take a save the server never answered, and say so when they cannot', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('kept', 'no copy', 'full disk'), async (how) => {
        const backend = syncBackend({ inbox: [], profile: [JANE] })
        const copy = await signedInWithCopy(backend, 'jane')
        if (how === 'full disk') jest.spyOn(copy, 'update').mockRejectedValue(new Error('The disk is full'))
        if (how === 'no copy') await cleared()
        const answer = backend.answer
        backend.busy = true
        backend.answer = (call) => {
          if (call.method === 'PATCH') throw new TypeError('Network request failed')
          return call.path === '/v0/users/me/'
            ? json(200, { ...JANE, offline_days: 30 }, { ETag: '"v"' })
            : answer(call)
        }
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(screen.getByTestId('profile-details-language-row')).toBeTruthy())
        await type('Ada', '')
        expect(!!screen.queryByTestId('profile-details-waiting')).toBe(how === 'kept')
        expect(screen.queryByTestId('profile-details-error')?.props.children).toBe(
          how === 'kept' ? undefined : 'Could not save your details.'
        )
        await view.unmount()
      }),
      { examples: [['kept'], ['no copy'], ['full disk']] }
    )
  })

  it('say so when a phone without internet cannot hold the change either', async () => {
    const { copy } = await led('no internet', { inbox: [], profile: [JANE] })
    jest.spyOn(copy, 'update').mockRejectedValue(new Error('The disk is full'))
    await render(<ProfileDetails />)
    await waitFor(() => expect(content('profile-details-email')).toBe(JANE.email))
    await type('Ada', '')
    expect(content('profile-details-error')).toBe('Could not save your details.')
  })

  it('are fetched again once another language is saved, if the keychain opens', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), async (opens) => {
        const backend = syncBackend({ inbox: [], profile: [JANE] })
        const before = await signedInWithCopy(backend, 'jane')
        const answer = backend.answer
        backend.answer = (call) => {
          if (call.path !== '/v0/users/me/') return answer(call)
          if (call.method === 'PATCH') locked.current = !opens
          return json(200, { ...JANE, language: call.method === 'PATCH' ? 'tr' : 'en', offline_days: 30 })
        }
        const view = await render(<ProfileDetails />)
        await waitFor(() => expect(screen.getByTestId('language-tr')).toBeTruthy())
        const me = backend.answer
        backend.answer = (call) =>
          call.path === '/v0/users/me/' && call.method === 'GET'
            ? json(200, { ...JANE, language: 'tr', offline_days: 30 })
            : me(call)
        await fireEvent.press(screen.getByTestId('language-tr'))
        await quiet()
        locked.current = false
        await view.unmount()
        const after = await openNow()
        expect(after !== null && after !== before).toBe(opens)
      }),
      { examples: [[true], [false]] }
    )
  })
})

describe('the working offline screen', () => {
  it('lists what waits in the order it was made, and cancels the one pressed unless it is on its way', async () => {
    await fc.assert(
      fc.asyncProperty(inbox, fc.boolean(), fc.boolean(), async (rows, renames, goes) => {
        const { copy } = await led('offline by choice', { inbox: rows, profile: [JANE] })
        const unread = rows.filter(({ read_at }) => !read_at)
        for (const { id } of unread) await doing(() => copy.update('inbox', id, { read_at: READ_AT }))
        if (renames) await doing(() => copy.update('profile', 'jane', { first_name: 'Ada', last_name: '' }))
        const view = await render(<WorkingOffline />)
        await quiet()

        const expected = [
          ...unread.map(({ message, kind }) => [`Mark as read: ${message ?? kind}`, '']),
          ...(renames ? [['Change your name', 'First name: Ada\nLast name: Not set']] : []),
        ]
        const texts = (of: RegExp) => screen.queryAllByTestId(of).map(({ props }) => props.children)
        expect(texts(/^offline-what-/)).toEqual(expected.map(([what]) => what))
        expect(texts(/^offline-fields-/)).toEqual(expected.map(([, fields]) => fields))
        expect(texts(/^offline-note-/)).toEqual(expected.map(() => WAITING))
        expect(!!screen.queryByTestId('offline-nothing')).toBe(expected.length === 0)
        expect(!!screen.queryByTestId('offline-cancel-hint')).toBe(expected.length > 0)

        const discardPending = jest.fn(async () => goes)
        Object.assign(copy, { discardPending })
        for (const button of screen.queryAllByTestId(/^offline-cancel-\d+$/).slice(-1)) {
          await fireEvent.press(button)
          await quiet()
          expect(discardPending.mock.calls).toEqual([[expected.length]])
          expect(!!screen.queryByTestId('offline-error')).toBe(!goes)
        }
        await view.unmount()
      }),
      {
        examples: [
          [[UNREAD], true, true],
          [[UNREAD], false, false],
          [[{ ...UNREAD, read_at: READ_AT as unknown as null }], false, true],
        ],
      }
    )
  })

  it('settles a name changed twice the way it is pressed', async () => {
    const names = fc.constantFrom('Ada', 'Eve', '')
    await fc.assert(
      fc.asyncProperty(names, names, fc.boolean(), async (mine, theirs, keeps) => {
        fc.pre(mine !== theirs)
        const backend = syncBackend({ inbox: [], profile: [JANE] })
        const copy = await signedInWithCopy(backend, 'jane')
        backend.elsewhere('profile', 'jane', { first_name: theirs })
        await doing(() => copy.update('profile', 'jane', { first_name: mine }))
        await doing(() => copy.sync())
        const details = await render(<ProfileDetails />)
        await waitFor(() =>
          expect(content('profile-details-waiting')).toBe(
            'Also changed somewhere else. Choose which one to keep on the Working offline page.'
          )
        )
        await details.unmount()
        const view = await render(<WorkingOffline />)
        await quiet()
        expect(content('offline-mine-1')).toBe(`Yours\nFirst name: ${mine || 'Not set'}`)
        expect(content('offline-theirs-1')).toBe(`The other one\nFirst name: ${theirs || 'Not set'}`)
        await fireEvent.press(screen.getByTestId(keeps ? 'offline-keep-1' : 'offline-take-1'))
        await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
        await doing(() => copy.sync())
        expect(backend.row('profile', 'jane')?.first_name).toBe(keeps ? mine : theirs)
        expect((await copy.get('profile', 'jane'))?.first_name).toBe(keeps ? mine : theirs)
        await view.unmount()
      }),
      {
        examples: [
          ['Ada', 'Eve', true],
          ['Ada', 'Eve', false],
        ],
      }
    )
  })

  const refusals = fc.constantFrom(
    { status: 400, errors: { username: ['Taken.'] }, why: 'Taken.' },
    { status: 403, errors: { detail: 'Not yours.' }, why: 'Not yours.' },
    { status: 404, errors: null, why: "The change wasn't accepted." }
  )
  it('says why a change was refused, and tries it again or drops it, a press too many included', async () => {
    await fc.assert(
      fc.asyncProperty(
        refusals,
        fc.constantFrom('retry', 'discard', 'too late'),
        async ({ why, ...refusal }, press) => {
          const backend = syncBackend({ inbox: [], profile: [JANE] })
          const copy = await signedInWithCopy(backend, 'jane')
          backend.refusal = refusal
          await doing(() => copy.update('profile', 'jane', { username: 'ada' }))
          await doing(() => copy.sync())
          backend.refusal = undefined
          if (press === 'too late') jest.spyOn(copy, 'retryDead').mockRejectedValue(new Error('there is none'))
          const view = await render(<WorkingOffline />)
          await quiet()
          expect(content('offline-refused-why-1')).toBe(`Not saved: ${why}`)
          expect(content('offline-refused-fields-1')).toBe(`${LABELS.username}: ada`)
          await fireEvent.press(screen.getByTestId(press === 'discard' ? 'offline-discard-1' : 'offline-retry-1'))
          await quiet()
          expect(!!screen.queryByTestId('offline-refused-1')).toBe(press === 'too late')
          if (press !== 'too late') await waitFor(() => expect(screen.getByTestId('offline-nothing')).toBeTruthy())
          expect(backend.row('profile', 'jane')?.username).toBe(press === 'retry' ? 'ada' : null)
          await view.unmount()
        }
      ),
      {
        examples: (['retry', 'discard', 'too late'] as const).flatMap((press) =>
          [
            { status: 400, errors: { username: ['Taken.'] }, why: 'Taken.' },
            { status: 403, errors: { detail: 'Not yours.' }, why: 'Not yours.' },
            { status: 404, errors: null, why: "The change wasn't accepted." },
          ].map((refusal): [typeof refusal, typeof press] => [refusal, press])
        ),
      }
    )
  })

  it('says a notification deleted before it was marked is no longer there', async () => {
    const backend = syncBackend({ inbox: [UNREAD], profile: [JANE] })
    const copy = await signedInWithCopy(backend, 'jane')
    const answer = backend.answer
    backend.answer = (call) => {
      if (call.path === '/v0/sync/push') return json(503, {})
      if (call.path !== '/v0/sync/changes') return answer(call)
      return json(200, { changes: [{ op: 'delete', model: 'inbox', id: 'n1' }], cursor: 'later', has_more: false })
    }
    await doing(() => copy.update('inbox', 'n1', { read_at: READ_AT }))
    await doing(() => copy.sync())
    await render(<WorkingOffline />)
    await quiet()
    expect(content('offline-refused-what-1')).toBe('Mark a notification as read')
    expect(content('offline-refused-why-1')).toBe("Not saved: It's no longer there.")
  })

  it('goes offline and back as often as pressed, saying so when it could not catch up', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }), async (reached) => {
        const backend = syncBackend({ inbox: [], profile: [JANE] })
        const copy = await signedInWithCopy(backend, 'jane')
        const said: string[] = []
        const view = await render(<WorkingOffline />)
        await quiet()
        for (const reaches of reached) {
          await fireEvent.press(screen.getByTestId('offline-switch'))
          await waitFor(() => expect(content('offline-switch-label')).toBe('Go back online'))
          expect(copy.status().mode).toBe('offline')
          expect(screen.queryByTestId('offline-error')).toBeNull()
          backend.down = !reaches
          await doing(() => copy.update('profile', 'jane', { first_name: `${said.length}` }))
          const answer = backend.answer
          backend.answer = (call) => {
            const [line] = screen.queryAllByTestId('offline-progress')
            if (line) said.push(line.props.children)
            return answer(call)
          }
          await fireEvent.press(screen.getByTestId('offline-switch'))
          await waitFor(() =>
            expect(screen.getByTestId('offline-switch').props.accessibilityState.disabled).toBe(false)
          )
          backend.answer = answer
          expect(copy.status().mode).toBe('online')
          expect(!!screen.queryByTestId('offline-error')).toBe(!reaches)
        }
        for (const line of said) expect(line).toMatch(/^(Sending your changes: \d+ of \d+|Getting what's new: \d+)$/)
        await view.unmount()
      }),
      { examples: [[[true, false, true]]] }
    )
  })

  it('shows how far a sync has come, sending or fetching', async () => {
    const backend = syncBackend({ inbox: [UNREAD], profile: [JANE] })
    const copy = await signedInWithCopy(backend, 'jane')
    await render(<WorkingOffline />)
    let now: ReturnType<typeof copy.progress> = null
    jest.spyOn(copy, 'progress').mockImplementation(() => now)
    const heard: (() => void)[] = []
    jest.spyOn(copy, 'subscribeProgress').mockImplementation((listener) => (heard.push(listener), () => undefined))
    await screen.rerender(<WorkingOffline />)
    await fc.assert(
      fc.asyncProperty(fc.nat(500), fc.nat(500), async (done, total) => {
        now = { phase: 'push', sent: done, total }
        await act(async () => heard.forEach((listener) => listener()))
        expect(content('offline-progress')).toBe(`Sending your changes: ${done} of ${total}`)
        now = { phase: 'pull', received: done, remaining: total }
        await act(async () => heard.forEach((listener) => listener()))
        expect(content('offline-progress')).toBe(`Getting what's new: ${done}`)
      })
    )
  })

  it('has nothing to work with on a phone that holds no copy', async () => {
    await cleared()
    await render(<WorkingOffline />)
    expect(content('offline-off')).toBe("This isn't available right now.")
  })
})

describe('the way there', () => {
  it('is on the profile menu while there is a copy, and on the home screen while something needs them', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('no copy', 'nothing', 'refused'), async (what) => {
        const backend = syncBackend({ inbox: [], profile: [JANE] })
        const copy = await signedInWithCopy(backend, 'jane')
        if (what === 'refused') {
          backend.refusal = { status: 400, errors: {} }
          await doing(() => copy.update('profile', 'jane', { first_name: 'Ada' }))
          await doing(() => copy.sync())
        }
        if (what === 'no copy') await cleared()
        for (const [Page, link, there] of [
          [ProfileMenu, 'profile-offline-link', what !== 'no copy'],
          [Home, 'home-offline-link', what === 'refused'],
        ] as const) {
          forgetNavigation()
          const view = await render(<Page />)
          await quiet()
          const links = screen.queryAllByTestId(link)
          expect(links).toHaveLength(there ? 1 : 0)
          for (const each of links) await fireEvent.press(each)
          expect(navigation.push.mock.calls).toEqual(there ? [['/profile/offline']] : [])
          await view.unmount()
        }
      }),
      { examples: [['no copy'], ['nothing'], ['refused']] }
    )
  })
})

/** Every way out of the app that signs out: the screen, what is pressed there, and where it leads. */
const WAYS_OUT = [
  { Page: Home, presses: ['logout-button'], to: ['/login'], asks: true },
  { Page: TwoFactor, presses: ['profile-two-factor-logout'], to: ['/login'], asks: true },
  {
    Page: DeleteAccount,
    presses: ['delete-account-start', 'delete-account-confirm'],
    to: [{ pathname: '/deletion-scheduled', params: { on: READ_AT } }],
    asks: false,
  },
]

const read = secureStore.getItemAsync.getMockImplementation() as (key: string) => Promise<string | null>
/** The phone no longer says whose copy it holds, so none can be deleted. */
const seal = () =>
  secureStore.getItemAsync.mockImplementation(async (key) => {
    if (key === 'offline_copy') throw new Error('The keychain is locked')
    return read(key)
  })
const unseal = () => secureStore.getItemAsync.mockImplementation(read)

it('leaves by every way out whether or not the copy could be deleted, asking first only where they may stay', async () => {
  await fc.assert(
    fc.asyncProperty(fc.constantFrom(...WAYS_OUT), fc.boolean(), fc.boolean(), async (way, stays, sealed) => {
      const asked = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_, __, buttons) =>
          buttons?.find(({ style }) => (style === 'cancel') === stays)?.onPress?.()
        )
      asked.mockClear()
      const backend = syncBackend({ inbox: [UNREAD], profile: [JANE] })
      const copy = await signedInWithCopy(backend, 'jane')
      await doing(() => copy.goOffline())
      await doing(() => copy.update('inbox', 'n1', { read_at: READ_AT }))
      const answer = backend.answer
      backend.answer = (call) =>
        call.path === '/v0/users/me/deletion/'
          ? json(200, { deletion_mode: 'erase', after_days: 14, self_deletion: true, deletes_at: READ_AT })
          : answer(call)
      const second_factor = { required: true, required_from: null, reason: 'policy', has: false }
      backend.me = way.Page === TwoFactor ? { ...JANE, offline_days: 30, second_factor } : { ...JANE, offline_days: 30 }
      const view = await render(<way.Page />)
      await waitFor(() => expect(screen.getByTestId(way.presses[0])).toBeTruthy())
      forgetNavigation()
      if (sealed) seal()
      for (const press of way.presses) await fireEvent.press(screen.getByTestId(press))
      await quiet()
      unseal()
      const left = !(way.asks && stays)
      expect(asked).toHaveBeenCalledTimes(way.asks ? 1 : 0)
      expect(navigation.replace.mock.calls).toEqual(left ? [way.to] : [])
      expect(kept.has('session_token')).toBe(!left)
      expect((await openNow()) === null).toBe(left && !sealed)
      await view.unmount()
    }),
    {
      examples: WAYS_OUT.flatMap((way): [typeof way, boolean, boolean][] => [
        [way, false, false],
        [way, false, true],
        [way, true, false],
      ]),
    }
  )
})

it('leaves this phone even when its copy could not be deleted', async () => {
  await signedInWithCopy(syncBackend({ inbox: [UNREAD], profile: [JANE] }), 'jane')
  seal()
  await leaveThisPhone()
  unseal()
  expect(kept.has('session_token')).toBe(false)
})

it('opens the copy once signed in, and looks again whenever the app comes back in front', async () => {
  const heard = new Set<(state: string) => void>()
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: (state: string) => void) => {
    heard.add(listener)
    return { remove: () => heard.delete(listener) }
  }) as unknown as typeof AppState.addEventListener)
  await fc.assert(
    fc.asyncProperty(fc.array(fc.constantFrom('active', 'background'), { maxLength: 4 }), async (states) => {
      await cleared()
      const backend = syncBackend({ inbox: [], profile: [JANE] })
      const answer = backend.answer
      backend.answer = (call) =>
        call.path.endsWith('/auth/session') ? ok({ user: { id: 'jane' } }, { is_authenticated: true }) : answer(call)
      backend.me = { ...JANE, offline_days: 30 }
      kept.set('session_token', 'of-jane')
      const view = await render(<AuthenticatedLayout />)
      await waitFor(async () => expect(kept.has('offline_copy')).toBe(true))
      await quiet()
      const asked = () => backend.calls.filter(({ path }) => path === '/v0/users/me/').length
      const syncs = () => backend.calls.filter(({ path }) => path === '/v0/sync/changes').length
      for (const state of states) {
        const [before, synced] = [asked(), syncs()]
        await act(async () => [...heard].forEach((listener) => listener(state)))
        await quiet()
        expect(asked() - before).toBe(state === 'active' ? 1 : 0)
        expect(syncs() > synced).toBe(state === 'active')
      }
      // A phone locked meanwhile keeps the app open as it was.
      locked.current = true
      await act(async () => [...heard].forEach((listener) => listener('active')))
      await quiet()
      locked.current = false
      expect(screen.getByTestId('slot')).toBeTruthy()
      await view.unmount()
    }),
    { examples: [[['active', 'background']]] }
  )
})
