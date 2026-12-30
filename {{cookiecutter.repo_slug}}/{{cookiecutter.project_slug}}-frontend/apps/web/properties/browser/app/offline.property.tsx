{% if cookiecutter.legal_documents != "excluded" -%}
import { LegalVersionEditor } from '@/components/app-admin/LegalVersionEditor'
{% endif -%}
{% if cookiecutter.oauth_provider != "excluded" -%}
import { ConsentSignOut } from '@/components/app-auth/ConsentSignOut'
{% endif -%}
import { LogoutButton } from '@/components/app-auth/LogoutButton'
import { NotificationsList } from '@/components/app-auth/NotificationsList'
import { OfflinePanel } from '@/components/app-auth/OfflinePanel'
import { ProfileNameForm } from '@/components/app-auth/ProfileNameForm'
import { StorageChoices } from '@/components/app-legal/StorageChoices'
import { OfflineDesk } from '@/components/app-offline/OfflineDesk'
import { EditModeProvider } from '@/components/app/EditMode'
import { OfflineProvider, useOffline } from '@/components/app/OfflineProvider'
import { WaitingChanges } from '@/components/app/WaitingChanges'

import OfflinePage from '@/app/offline/page'
import { type Language, languages } from '@/i18n/config'
import { LanguageProvider } from '@/lib/LanguageContext'
import { SessionProvider } from '@/lib/SessionContext'
import { openCopy, sendLater } from '@/lib/offline'
import { type ChangedField, changeTitle, changedFields, pageOf, refusalOf } from '@/lib/offlineChanges'
import { type Kept, readKept, saySignedOut, writeKept } from '@/lib/offlineKept'
import { chooseToKeep } from '@/lib/storageChoices'
import { throwAMistake } from '@/lib/submit'
import { useStaffEdit } from '@/lib/useStaffEdit'

import type { DeviceCopy, DeviceTables } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { syncServer } from '../../support/device'
import { freshDom } from '../../support/dom'
import { navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { PreconditionRequiredError } from '@isikk/core/hooks'
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, describe, expect, vi } from 'vitest'

// One browser's databases, as every open of an example shares them; a new example takes a new browser.
const browser = vi.hoisted(() => ({ store: null as unknown }))
vi.mock('@isikk/core/sync', async (original) => {
  const sync = await original<typeof import('@isikk/core/sync')>()
  return { ...sync, createIndexedDBAdapter: () => browser.store }
})
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.example.test' }))
// The browser these run in is at localhost, and takes no other domain's cookie.
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'localhost' } }))
vi.mock('@/config/names', () => ({ nameRequirement: () => 'full_with_optional_username' }))

const DAY = 24 * 60 * 60 * 1000
const name = fc.stringMatching(/^[A-Z][a-z]{1,9}$/)
const item = fc.record({
  id: fc.uuid(),
  message: name,
  read_at: fc.option(fc.constant('2026-01-05T00:00:00Z'), { nil: null }),
  created_at: fc.date({ min: new Date('2024-01-01'), max: new Date('2026-01-01'), noInvalidDate: true }).map(String),
})
const inboxOf = (items: { created_at: string }[]) =>
  items.map((one) => ({
    ...one,
    user: 'u1',
    created_at: new Date(one.created_at).toISOString(),
  })) as unknown as DeviceTables['inbox'][]
const profileOf = (id: string, username: string | null = null) =>
  ({
    id,
    first_name: 'Jane',
    last_name: 'Doe',
    username,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }) as unknown as DeviceTables['profile']

type Browser = { caches: Map<string, unknown>; unregistered: () => number }

/** A browser with nothing in it, that may take pushes too, or have no worker yet. */
async function aBrowser(server: ReturnType<typeof syncServer>, worker: 'none' | 'offline' | 'push'): Promise<Browser> {
  const { createMemoryAdapter } = await import('@isikk/core/sync')
  const memory = createMemoryAdapter()
  browser.store = memory
  freshDom()
  window.localStorage.clear()
  const stored = new Map<string, unknown>([['/_next/static/chunks/old.js', 'file']])
  const unregister = vi.fn()
  const registration = {
    pushManager: { getSubscription: async () => (worker === 'push' ? {} : null) },
    unregister,
  }
  vi.stubGlobal('fetch', server.fetch)
  vi.stubGlobal('indexedDB', {})
  vi.stubGlobal('caches', {
    open: async () => ({
      addAll: async (files: string[]) => files.forEach((file) => stored.set(file, 'file')),
      put: async (path: string, answer: unknown) => void stored.set(path, answer),
      keys: async () => [...stored.keys()].map((path) => ({ url: `http://app.example.test${path}` })),
      delete: async (url: string) => stored.delete(new URL(url).pathname),
    }),
    delete: async () => stored.clear(),
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    value: {
      register: async () => registration,
      getRegistration: async () => (worker === 'none' ? undefined : registration),
    },
    configurable: true,
  })
  return { caches: stored, unregistered: () => unregister.mock.calls.length }
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

const seen: { offline: ReturnType<typeof useOffline> | null } = { offline: null }
function Inside() {
  const offline = useOffline()
  return (
    <button type="button" onClick={() => (seen.offline = offline)}>
      {offline.copy ? 'open' : offline.ready && 'none'}
    </button>
  )
}
function app(user: string | null, days: number | null | undefined, language: Language, children?: React.ReactNode) {
  const session = user
    ? { user: { id: user, display: user, email: `${user}@x.test`, offline_days: days ?? undefined } }
    : null
  return (
    <SessionProvider session={session}>
      <LanguageProvider language={language}>
        <OfflineProvider days={days}>
          <Inside />
          <WaitingChanges />
          <OfflinePanel />
          {children}
        </OfflineProvider>
      </LanguageProvider>
    </SessionProvider>
  )
}
const settled = async () => {
  await waitFor(() => screen.getByRole('button', { name: /^(open|none)$/ }))
  // What a hook returned follows the screen by a moment.
  await act(async () => {})
  return screen.queryByRole('button', { name: 'open' }) !== null
}

const PENDING = { first_name: 'Ada' }

/** Leaves a copy in the browser as an earlier visit did, maybe with a change nobody has sent. */
async function leftBehind(server: ReturnType<typeof syncServer>, kept: Kept, waits: boolean) {
  const copy = await openCopy(kept.user)
  await copy.sync()
  if (waits) {
    server.online = false
    await copy.update('profile', kept.user, PENDING)
    server.online = true
  }
  copy.close()
  writeKept(kept)
}

const world = fc.record({
  user: fc.constantFrom('u1', 'u1', null),
  days: fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 1, max: 90 }) }, fc.constantFrom(null, undefined)),
  language: fc.constantFrom(...languages),
  allowed: fc.oneof({ weight: 4, arbitrary: fc.constant(true) }, fc.constant(false)),
  capable: fc.oneof({ weight: 6, arbitrary: fc.constant(true) }, fc.constant(false)),
  onItsPage: fc.boolean(),
  worker: fc.constantFrom('none' as const, 'offline' as const, 'push' as const),
  page: fc.constantFrom('fine' as const, 'refused' as const, 'bare' as const),
  before: fc.option(
    fc.record({
      user: fc.constantFrom('u1', 'u1', 'u2'),
      // One the site has since dropped too.
      language: fc.constantFrom<string>(...languages, 'xx'),
      age: fc.option(fc.integer({ min: 0, max: 200 }), { nil: undefined }),
      days: fc.integer({ min: 1, max: 90 }),
      waits: fc.boolean(),
      paged: fc.boolean(),
    }),
    { nil: null }
  ),
})
type World = typeof world extends fc.Arbitrary<infer T> ? T : never
const BEFORE = { user: 'u1', language: languages[0], age: 1, days: 30, waits: false, paged: false }
const CALM: World = {
  user: 'u1',
  days: 30,
  language: languages[0],
  allowed: true,
  capable: true,
  onItsPage: false,
  worker: 'offline',
  page: 'fine',
  before: null,
}
// What 50 draws may miss.
const CORNERS: [World][] = [
  [CALM],
  [{ ...CALM, page: 'bare' }],
  [{ ...CALM, page: 'refused' }],
  [{ ...CALM, days: null }],
  [{ ...CALM, days: undefined }],
  [{ ...CALM, allowed: false }],
  [{ ...CALM, capable: false }],
  [{ ...CALM, days: null, before: BEFORE }],
  [{ ...CALM, worker: 'none', before: { ...BEFORE, user: 'u2' } }],
  [{ ...CALM, worker: 'push', before: { ...BEFORE, user: 'u2', waits: true } }],
  [{ ...CALM, before: { ...BEFORE, paged: true } }],
  [{ ...CALM, before: { ...BEFORE, language: 'xx' } }],
  [{ ...CALM, before: { ...BEFORE, waits: true } }],
  [{ ...CALM, user: null }],
  [{ ...CALM, user: null, onItsPage: true }],
  [{ ...CALM, user: null, onItsPage: true, before: BEFORE }],
  [{ ...CALM, user: null, onItsPage: true, before: { ...BEFORE, age: undefined } }],
  [{ ...CALM, user: null, onItsPage: true, before: { ...BEFORE, age: 31 } }],
  [{ ...CALM, user: null, onItsPage: true, before: { ...BEFORE, age: 31, waits: true } }],
]

describe('the copy a browser keeps', () => {
  test.prop([world], { examples: CORNERS })(
    "is its person's own, only where it may be kept, and never loses what waits in it by itself",
    async ({ user, days, language, allowed, capable, onItsPage, worker, page, before }) => {
      const owner = before?.user ?? 'u1'
      const server = syncServer(owner, [], profileOf(owner))
      if (page === 'refused') server.page = () => new Response('', { status: 503 })
      if (page === 'bare') server.page = () => new Response('')
      const { caches } = await aBrowser(server, worker)
      const today = new Date().toISOString().slice(0, 10)
      if (before) {
        const synced = before.age === undefined ? undefined : Date.now() - Math.max(0, before.age - 0.5) * DAY
        const kept = { user: owner, language: before.language, days: before.days, synced }
        await leftBehind(server, before.paged ? { ...kept, page: today } : kept, before.waits)
      }
      if (!allowed) window.localStorage.setItem('storage-off', JSON.stringify(['offline-copy']))
      if (!capable) vi.stubGlobal('caches', undefined)
      if (!capable) Reflect.deleteProperty(window, 'caches')
      navigation.pathname = onItsPage ? '/offline' : '/'
      // What waited stays unsent while this example looks.
      server.answers = before?.waits ? 503 : 200

      const { unmount } = render(app(user, days, language))
      const open = await settled()

      const acts = capable && days !== undefined
      const old = !user && before !== null && !before.waits && (before.age ?? 0) > before.days
      const mayKeep = user ? typeof days === 'number' && allowed : onItsPage && before !== null && !old
      expect(open).toBe(acts && mayKeep)
      const kept = readKept()
      if (open) expect(kept?.user).toBe(user ?? before?.user)
      if (acts && user) expect(kept?.user ?? user).toBe(user)
      if (acts && user && !mayKeep) expect([kept, before ? caches.size : 0]).toEqual([null, 0])
      if (!acts) expect(kept?.user).toBe(before?.user)
      if (open && user && page !== 'refused') await waitFor(() => expect(readKept()?.page).toBe(today))
      unmount()

      if (open && before?.waits && kept?.user === before.user && capable) {
        const again = await openCopy(before.user)
        expect((await again.pendingEntries()).map(({ body }) => body)).toEqual([PENDING])
        again.close()
      }
    }
  )

  test.prop([fc.boolean(), fc.boolean(), fc.constantFrom('Keep them', 'Delete and go on', 'Escape'), fc.boolean()], {
    examples: [
      [true, true, 'Keep them', true],
      [true, true, 'Escape', true],
      [true, true, 'Delete and go on', true],
      [true, false, 'Delete and go on', true],
      [false, true, 'Keep them', true],
      [true, true, 'Keep them', false],
    ],
  })('goes when they sign out, once they have said so about what waits', async (waits, ask, answer, keeps) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    navigation.pathname = '/'
    if (keeps) await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, waits)
    server.answers = 503
    const { unmount } = render(app('u1', keeps ? 30 : null, languages[0]))
    await settled()
    fireEvent.click(screen.getByRole('button', { name: /^(open|none)$/ }))

    let gone: boolean | undefined
    const { letGo } = seen.offline!
    await act(async () => void (ask ? letGo() : letGo({ ask })).then((is) => (gone = is)))
    const asks = keeps && waits && ask
    if (asks) {
      const dialog = await screen.findByRole('dialog')
      if (answer === 'Escape') fireEvent.keyDown(dialog, { key: 'Escape' })
      else fireEvent.click(screen.getByRole('button', { name: answer }))
    }
    const stays = asks && answer !== 'Delete and go on'
    await waitFor(() => expect(gone).toBe(!stays))
    expect(readKept() === null).toBe(!stays)
    unmount()
  })

  test('is as if there were none where the browser refuses, or nobody provides one', async () => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'none')
    browser.store = {
      open: () => Promise.reject(new Error('refused')),
      deleteDatabase: () => Promise.reject(new Error('refused')),
    }
    const { unmount } = render(app('u1', 30, languages[0]))
    expect(await settled()).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'none' }))
    expect(await act(() => seen.offline!.letGo())).toBe(true)
    unmount()

    render(<Inside />)
    fireEvent.click(screen.getByRole('button'))
    expect(await seen.offline!.letGo()).toBe(true)
  })

  test('goes at once when they refuse it, however far its opening has come', async () => {
    const server = syncServer('u1', [], profileOf('u1'))
    for (const steps of Array.from({ length: 30 }, (_, index) => index)) {
      await aBrowser(server, 'none')
      const { unmount } = render(app('u1', 30, languages[0]))
      for (let step = 0; step < steps; step++) await act(() => Promise.resolve())
      act(() => chooseToKeep('offline-copy', false))
      expect(await settled()).toBe(false)
      await waitFor(() => expect(readKept()).toBeNull())
      unmount()
    }
  })
})

describe('a copy whose person signed out on the other host', () => {
  test.prop([fc.boolean(), fc.boolean(), fc.constantFrom('u1', 'u2')], {
    examples: [
      [true, true, 'u1'],
      [true, false, 'u1'],
      [false, true, 'u1'],
      [false, false, 'u1'],
      [false, false, 'u2'],
    ],
  })('goes from here too, unless something waits in it or it is not theirs', async (waits, onItsPage, who) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30, synced: Date.now() }, waits)
    server.answers = 503
    document.cookie = 'offline-signed-out=; path=/; max-age=0'
    document.cookie = `offline-signed-out=${who}; path=/`
    navigation.pathname = onItsPage ? '/offline' : '/'
    const { unmount } = render(app(null, null, languages[0]))
    const stays = waits || who !== 'u1'
    expect(await settled()).toBe(onItsPage && stays)
    expect(readKept() !== null).toBe(stays)
    unmount()
    document.cookie = 'offline-signed-out=; path=/; max-age=0'
  })

  test('is said by signing out where none is kept', async () => {
    await aBrowser(syncServer('u1', [], profileOf('u1')), 'offline')
    navigation.pathname = '/'
    expect(() => saySignedOut('u1')).not.toThrow()
    const { unmount } = render(app('u1', 30, languages[0]))
    await settled()
    window.localStorage.clear()
    fireEvent.click(screen.getByRole('button', { name: 'open' }))
    expect(await act(() => seen.offline!.letGo())).toBe(true)
    unmount()
  })
})

describe('what is written down about it', () => {
  test.prop([fc.oneof(fc.json(), fc.string(), fc.constant('{"user":"u1","days":"30"}'))])(
    'is read as nothing unless it says whose it is and for how long',
    (raw) => {
      window.localStorage.setItem('offline-copy', raw)
      const kept = readKept()
      expect(kept === null || (typeof kept.user === 'string' && typeof kept.days === 'number')).toBe(true)
    }
  )

  test.prop([fc.record({ user: fc.string(), language: fc.string(), days: fc.nat(), synced: fc.nat() })])(
    'is read as it was written',
    (kept) => {
      writeKept(kept)
      expect(readKept()).toEqual(kept)
    }
  )
})

type Fate = 'waits' | 'clashes' | 'refused'

describe('the offline page', () => {
  test.prop(
    [
      fc.uniqueArray(item, { maxLength: 5, selector: ({ id }) => id }),
      fc.option(name, { nil: null }),
      fc.constantFrom<Fate>('waits', 'clashes', 'refused'),
      fc.boolean(),
      name.filter((typed) => typed !== 'Jane' && typed !== 'Grace'),
      fc.constantFrom(null, '/profile', '//elsewhere.test'),
    ],
    {
      examples: [
        [[], null, 'waits', true, 'Ada', null],
        [[], 'jane', 'clashes', true, 'Ada', '/profile'],
        [[], 'jane', 'clashes', false, 'Ada', null],
        [[], 'jane', 'refused', true, 'Ada', null],
        [[], 'jane', 'refused', false, 'Ada', null],
        [
          [
            { id: 'n1', message: 'One', read_at: null, created_at: '2025-01-01' },
            { id: 'n2', message: 'Two', read_at: '2025-02-01', created_at: '2025-01-02' },
          ],
          'jane',
          'waits',
          false,
          'Ada',
          null,
        ],
      ],
    }
  )(
    'lists the inbox newest first, and takes a change through whatever becomes of it',
    async (items, username, fate, first, typed, from) => {
      const inbox = inboxOf(items)
      const server = syncServer('u1', inbox, profileOf('u1', username))
      await aBrowser(server, 'offline')
      await leftBehind(server, { user: 'u1', language: languages[0], days: 30, synced: Date.now() }, false)
      server.answers = 503
      navigation.pathname = '/offline'
      window.history.replaceState(null, '', from ? `/offline?from=${encodeURIComponent(from)}` : '/offline')
      const { unmount } = render(app('u1', 30, languages[0], await OfflinePage()))
      await waitFor(() => screen.getByRole('heading', { name: 'Profile' }))

      const text = document.body.textContent!
      const newest = [...inbox].sort((a, b) => b.created_at.localeCompare(a.created_at))
      const marks = screen.queryAllByRole('button', { name: 'Mark read' })
      expect(marks).toHaveLength(inbox.filter(({ read_at }) => !read_at).length)
      expect(newest.every(({ message }) => text.includes(String(message)))).toBe(true)
      const again = screen.queryByRole('link', { name: 'Try that page again' })
      expect(again?.getAttribute('href') ?? null).toBe(from && (from === '/profile' ? from : '/'))
      if (marks.length > 0) {
        fireEvent.click(marks[0])
        await waitFor(() =>
          expect(screen.queryAllByRole('button', { name: 'Mark read' })).toHaveLength(marks.length - 1)
        )
      }

      fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'x'.repeat(200) } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await screen.findByText(/at most/)
      fireEvent.change(screen.getByLabelText('First name'), { target: { value: typed } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await screen.findByText(new RegExp(`^First name: ${typed}$`))

      if (fate === 'waits') {
        const [cancel] = screen.getAllByRole('button', { name: 'Cancel' }).slice(-1)
        fireEvent.click(cancel)
        await waitFor(() => expect(screen.queryByText(new RegExp(`^First name: ${typed}$`))).toBeNull())
        expect(server.row('profile', 'u1').first_name).toBe('Jane')
      } else {
        server.answers = 200
        if (fate === 'clashes') server.elsewhere('profile', 'u1', { first_name: 'Grace' })
        else server.refusal = { status: 400, errors: { first_name: ['Not that one.'] } }
        fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
        const [mine, theirs] = fate === 'clashes' ? ['Keep mine', 'Keep the other'] : ['Try again', 'Discard']
        await screen.findAllByRole('button', { name: mine })
        server.refusal = null
        for (const button of screen.getAllByRole('button', { name: first ? mine : theirs })) fireEvent.click(button)
        const theirsLeft = fate === 'clashes' ? 'Grace' : 'Jane'
        const left = first ? typed : theirsLeft
        await waitFor(() => expect(screen.queryByRole('button', { name: mine })).toBeNull())
        await waitFor(() => screen.getByRole('button', { name: 'Update now' }))
        fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
        await waitFor(() => expect(server.row('profile', 'u1').first_name).toBe(left))
      }
      unmount()
    }
  )

  test('says what it has none of, and what keeps it from being current', async () => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    navigation.pathname = '/offline'
    const { unmount } = render(app(null, null, languages[0], <OfflineDesk />))
    expect(await settled()).toBe(false)
    unmount()
    for (const answers of [401, 404]) {
      await aBrowser(server, 'offline')
      server.answers = answers
      const { unmount } = render(app('u1', 30, languages[0], <OfflineDesk />))
      await screen.findByRole('alert')
      unmount()
    }
  })

  test('says there is no internet, and takes a name where there was none', async () => {
    const unnamed = { ...profileOf('u1'), first_name: null, last_name: null } as unknown as DeviceTables['profile']
    const server = syncServer('u1', [], unnamed)
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, false)
    server.online = false
    render(app('u1', 30, languages[0], <OfflineDesk />))
    const first = await screen.findByLabelText<HTMLInputElement>('First name')
    expect(first.value).toBe('')
    await screen.findByText("You're offline")
  })

  test('counts what it does not list, and says when a change is gone already or an update fails', async () => {
    const items = Array.from({ length: 60 }, (_, index) => ({
      id: `n${index}`,
      message: `Note ${index}`,
      read_at: null,
      created_at: `2025-01-01T00:00:${String(index).padStart(2, '0')}Z`,
    }))
    const server = syncServer('u1', inboxOf(items), profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, false)
    const before = await openCopy('u1')
    server.answers = 503
    for (const { id } of items) await before.update('inbox', id, { read_at: 'now' })
    before.close()
    render(app('u1', 30, languages[0], <OfflineDesk />))
    await screen.findByText(/^And 10 more/)

    fireEvent.click(screen.getByRole('button', { name: 'open' }))
    const copy = seen.offline!.copy as DeviceCopy
    vi.spyOn(copy, 'discardPending').mockResolvedValueOnce(false)
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    await waitFor(() => expect(toast.info).toHaveBeenCalledOnce())
    vi.spyOn(copy, 'syncFully').mockRejectedValueOnce(new Error('no'))
    fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
  })
})

describe("staff's edit of a row kept nowhere here", () => {
  type Answer = 'saved' | 'refused' | 'nothing'
  test.prop(
    [fc.array(fc.constantFrom<Answer>('saved', 'refused', 'nothing'), { minLength: 1, maxLength: 4 }), fc.boolean()],
    {
      examples: [
        [['nothing', 'saved'], true],
        [['saved', 'refused'], true],
        [['nothing'], false],
      ],
    }
  )('is sent at once or waits in order, and says which', async (answers, versioned) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    navigation.pathname = '/'
    server.answers = 503
    const sent = vi.fn()
    const { result, unmount } = renderHook(() => useStaffEdit([{ model: 'users', id: 'p1' }], sent), {
      wrapper: ({ children }) => app('u1', 30, languages[0], children),
    })
    await settled()
    let waits = false
    for (const [index, answer] of answers.entries()) {
      const send = vi.fn(async () => {
        if (answer === 'nothing') throw new TypeError('Failed to fetch')
        return {
          ...(answer === 'refused' && { error: {} }),
          response: new Response(null, { status: answer === 'saved' ? 200 : 400 }),
        }
      })
      const edit = {
        model: 'users' as const,
        id: 'p1',
        changes: { labels: [`l${index}`] },
        row: { id: 'p1', labels: [] } as never,
        etag: versioned ? '"1"' : null,
        label: 'Labels of Jane',
      }
      const isSaved = await act(() => result.current.save(edit, send, { failure: 'Could not save.' }))
      expect(send).toHaveBeenCalledTimes(waits ? 0 : 1)
      if (!waits) expect(isSaved).toBe(answer === 'saved' || (answer === 'nothing' && versioned))
      waits ||= answer === 'nothing' && versioned
      await waitFor(() => expect(result.current.waiting).toBe(waits))
    }
    if (waits) {
      fireEvent.click(screen.getByRole('button', { name: 'open' }))
      const copy = seen.offline!.copy!
      const [{ seq }] = await copy.pendingEntries()
      await act(() => copy.discardPending(seq))
      await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    }
    unmount()
  })

  test('is only theirs to drop once they may no longer see the row', async () => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, false)
    const before = await openCopy('u1')
    const row = { id: 'p1', labels: [] } as never
    await before.queueUpdate('users', 'p1', { labels: ['l1'] }, { row, etag: '"1"', label: 'Labels of Jane' })
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) =>
      new Request(input, init).method === 'PATCH'
        ? new Response('{"current":null}', { status: 412, headers: { ETag: '"2"' } })
        : server.fetch(input, init)
    )
    await before.sync()
    before.close()
    vi.stubGlobal('fetch', server.fetch)
    server.answers = 503
    const { unmount } = render(app('u1', 30, languages[0], <OfflineDesk />))
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }))
    await waitFor(() => expect(screen.queryByText('Labels of Jane')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Keep mine' })).toBeNull()
    unmount()
  })
})

const t = ((key: string) => key) as never

const STAFF_FIELDS = ['body', 'note', 'effective_at', 'requires_reacceptance']

describe('a name saved on its own page', () => {
  test.prop([name, fc.constantFrom('answers' as const, 'waits' as const, 'nowhere' as const)], {
    examples: [
      ['Ada', 'answers'],
      ['Ada', 'waits'],
      ['Ada', 'nowhere'],
    ],
  })('waits on the device when nothing answers, where a copy is kept', async (typed, fate) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    vi.clearAllMocks()
    const onSaved = vi.fn()
    const user = { email: 'j@x.test', first_name: 'Jane', last_name: 'Doe', username: 'jane', etag: '"1"' }
    const { unmount } = render(
      app(
        'u1',
        fate === 'nowhere' ? null : 30,
        languages[0],
        <EditModeProvider>
          <ProfileNameForm user={user} onSaved={onSaved} />
        </EditModeProvider>
      )
    )
    expect(await settled()).toBe(fate !== 'nowhere')
    const saved = { ...user, first_name: typed }
    vi.stubGlobal('fetch', async () => {
      if (fate !== 'answers') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify(saved), {
        status: 200,
        headers: { ETag: '"1"', 'Content-Type': 'application/json' },
      })
    })
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    if (fate === 'nowhere') {
      await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
      expect(onSaved).not.toHaveBeenCalled()
    } else await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved))
    unmount()
  })

  test('is refused loudly when it carries no version', () => {
    expect(() => throwAMistake(new PreconditionRequiredError())).toThrow(PreconditionRequiredError)
    expect(throwAMistake(new TypeError('Failed to fetch'))).toBeUndefined()
  })
})

test.prop([fc.boolean()], { examples: [[true], [false]] })(
  'unticking it where storage is listed asks first about what waits',
  async (goes) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, true)
    server.answers = 503
    const listed = { name: 'sync', choice: 'offline' } as never
    const { unmount } = render(app('u1', 30, languages[0], <StorageChoices items={[listed]} />))
    expect(await settled()).toBe(true)
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Allow sync' })
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(box)
    save()
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: goes ? 'Delete and go on' : 'Keep them' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(box.checked).toBe(!goes))
    if (goes) {
      await waitFor(() => expect(box.disabled).toBe(false))
      fireEvent.click(box)
      save()
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
      expect(box.checked).toBe(true)
    }
    unmount()
  }
)

describe('signing out while something waits', () => {
  const ways = [
    ['Log out', <LogoutButton key="log-out" />],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['Sign in as somebody else', <ConsentSignOut key="consent" name="Jane" authorizeUrl="http://app.example.test/" />],
{%- endif %}
  ] as const
  test.prop([fc.constantFrom(...ways), fc.boolean()], {
    examples: ways.map((way): [(typeof ways)[number], boolean] => [way, false]),
  })('goes on only once they let it go', async ([button, page], goes) => {
    const server = syncServer('u1', [], profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, true)
    server.answers = 503
    const { unmount } = render(app('u1', 30, languages[0], page))
    expect(await settled()).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: button }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: goes ? 'Delete and go on' : 'Keep them' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (goes) await waitFor(() => expect(navigation.push).toHaveBeenCalledOnce())
    else expect(navigation.push).not.toHaveBeenCalled()
    expect(readKept() === null).toBe(goes)
    unmount()
  })
})

test.prop([fc.boolean()], { examples: [[true], [false]] })(
  'a notification marked read with nothing answering waits where a copy is kept',
  async (keeps) => {
    const [one] = inboxOf([{ id: 'n1', message: 'One', read_at: null, created_at: '2025-01-01' }] as never)
    const server = syncServer('u1', [one], profileOf('u1'))
    await aBrowser(server, 'offline')
    await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, false)
    const list = <NotificationsList initialItems={[one] as never} />
    const { unmount } = render(app('u1', keeps ? 30 : null, languages[0], list))
    expect(await settled()).toBe(keeps)
    server.online = false
    fireEvent.click(screen.getByRole('button', { name: 'Mark read' }))
    await waitFor(() => expect(keeps ? toast.info : toast.error).toHaveBeenCalledOnce())
    expect(screen.queryAllByRole('button', { name: 'Mark read' })).toHaveLength(keeps ? 0 : 1)
    unmount()
  }
)

{% if cookiecutter.legal_documents != "excluded" -%}
test('a draft is read again once what waited for it is gone', async () => {
  const server = syncServer('u1', [], profileOf('u1'))
  await aBrowser(server, 'offline')
  await leftBehind(server, { user: 'u1', language: languages[0], days: 30 }, false)
  const version = { id: 'v1', document: 'terms', label: '2', note: '', status: 'draft', texts: [] } as never
  render(
    app(
      'u1',
      30,
      languages[0],
      <LegalVersionEditor version={version} etag='"1"' texts={[]} languages={[languages[0]]} mayManage />
    )
  )
  expect(await settled()).toBe(true)
  server.online = false
  fireEvent.change(screen.getByLabelText('What changed'), { target: { value: 'Shorter' } })
  fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1)!)
  const publish = screen.getByRole<HTMLButtonElement>('button', { name: 'Publish' })
  await screen.findByText(/^A change to this draft/)
  expect(publish.disabled).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'open' }))
  const copy = seen.offline!.copy!
  const [{ seq }] = await copy.pendingEntries()
  await act(() => copy.discardPending(seq))
  await waitFor(() => expect(navigation.refresh).toHaveBeenCalledOnce())
})

{% endif -%}
describe('a waiting change', () => {
  const FIELDS = ['first_name', 'last_name', 'username', 'read_at', 'other']
  test.prop([
    fc.constantFrom('inbox', 'profile', 'things'),
    fc.option(fc.dictionary(fc.constantFrom(...FIELDS), fc.oneof(fc.string(), fc.constant(null))), { nil: undefined }),
    fc.option(fc.dictionary(fc.constantFrom(...FIELDS), fc.string()), { nil: undefined }),
  ])('has a name, and says each field it writes but the moment something was read', (model, body, current) => {
    expect(changeTitle({ model }, t)).not.toBe('')
    const conflict = current && { etag: null, current }
    const fields: ChangedField[] = changedFields({ body, conflict } as never, t)
    expect(fields.map(({ field }) => field)).toEqual(Object.keys(body ?? {}).filter((field) => field !== 'read_at'))
    for (const { field, mine, theirs } of fields) {
      expect([mine, theirs]).toEqual([body?.[field] ?? '', current?.[field] ?? ''])
    }
  })

  test.prop(
    [fc.constantFrom(...STAFF_FIELDS), fc.string({ maxLength: 400 }), fc.string({ maxLength: 400 }), fc.boolean()],
    {
      examples: STAFF_FIELDS.map((field): [string, string, string, boolean] => [
        field,
        `${'a'.repeat(300)}b`,
        'a'.repeat(300),
        true,
      ]).concat([['note', `b${'a'.repeat(300)}`, 'a'.repeat(300), true]]),
    }
  )('says both sides of a clash in words, short enough to read', (field, mine, theirs, yes) => {
    const rich = (text: string) => ({ format: 'tiptap', doc: { type: 'doc', content: [{ type: 'text', text }] } })
    const value = { body: rich(mine), requires_reacceptance: yes, effective_at: '2026-01-01T00:00:00Z' }[field] ?? mine
    const other = { body: rich(theirs), requires_reacceptance: !yes, effective_at: null }[field] ?? theirs
    const conflict = { etag: '', current: { [field]: other } }
    const [said] = changedFields({ body: { [field]: value }, conflict } as never, t)
    expect(Math.max(said.mine.length, said.theirs.length)).toBeLessThanOrEqual(202)
    expect(said.label).not.toBe('')
  })

  test.prop([fc.constantFrom('users', 'document-versions', 'document-texts', 'inbox'), fc.uuid()])(
    'leads to the page of its row, where it has one, by its own words',
    (model, id) => {
      expect(changeTitle({ model, label: 'Mine' }, t)).toBe('Mine')
      expect(pageOf({ model, id })?.endsWith(id) ?? true).toBe(true)
    }
  )

  test.prop([
    fc.constantFrom('deleted' as const, 'rejected' as const),
    fc.oneof(
      fc.constant(undefined),
      fc.record({ detail: fc.string({ minLength: 1 }) }),
      fc.record({ first_name: fc.array(fc.string({ minLength: 1 }), { minLength: 1 }) })
    ),
  ])('says why it was refused, whatever the server said', (reason, errors) => {
    expect(refusalOf({ reason, errors } as never, t).length).toBeGreaterThan(0)
  })

  test('reads a rich text with an empty paragraph', () => {
    const body = { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }] } }
    expect(changedFields({ body: { body } } as never, t)[0].mine).toBe('')
  })

  test('is left nowhere without a copy, or one that cannot take it', async () => {
    expect(await sendLater(null, async () => {})).toBe(false)
    expect(await sendLater({} as DeviceCopy, async () => {})).toBe(true)
    expect(await sendLater({} as DeviceCopy, () => Promise.reject(new Error('full')))).toBe(false)
  })
})
