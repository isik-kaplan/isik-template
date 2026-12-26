import { cancelWaiting, forgetCopy, hadNoAnswer, keepCopy, maySignOut } from '@/lib/offline'

import { cleared, openNow, quiet, signedInWithCopy, syncBackend } from '../support/signedIn/sync'
import { kept, secureStore } from '../support/store'
import { createSQLiteAdapter } from '@isikk/core/sync'
import * as SQLite from 'expo-sqlite'
import fc from 'fast-check'
import { Alert } from 'react-native'

const DAY = 24 * 60 * 60 * 1000
const [phoneDatabase] = jest.mocked(createSQLiteAdapter).mock.calls[0]
const PEOPLE = ['ann', 'bob'] as const
const person = (id: string) => ({ id, first_name: id, last_name: '', username: null })

afterEach(cleared)

const step = fc.record({
  who: fc.constantFrom(...PEOPLE),
  server: fc.constantFrom('answers', 'refuses', 'is out of reach'),
  days: fc.constantFrom(null, 7, 30),
  // Since the copy was last brought up to date.
  age: fc.constantFrom(0, 6, 8, 29, 31),
  changes: fc.boolean(),
})

describe('the copy on the phone', () => {
  it("is only ever the signed-in person's, for as long as they may keep one, and never drops what waits for them", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 6 }), async (steps) => {
        await cleared()
        const backend = syncBackend({ profile: PEOPLE.map(person) })
        let held: { user: string; days: number; waits: boolean } | undefined
        for (const { who, server, days, age, changes } of steps) {
          kept.set('session_token', `of-${who}`)
          if (held) kept.set('offline_synced_at', String(Date.now() - age * DAY))
          backend.down = server === 'is out of reach'
          backend.me = server === 'refuses' ? undefined : { id: who, language: 'en', offline_days: days }
          // What waits stays waiting, whatever a copy tries behind this.
          backend.busy = held?.waits === true
          await keepCopy()

          let shown = false
          const past = held !== undefined && age > held.days
          if (server === 'answers') {
            const goesOn: boolean = held?.user === who && held.waits
            held = days === null ? undefined : { user: who, days, waits: goesOn }
            shown = held !== undefined
          } else if (held?.user === who) {
            shown = !past || (server === 'is out of reach' && held.waits)
            if (past && server === 'is out of reach' && !held.waits) held = undefined
          }
          const copy = await openNow()
          expect(copy !== null).toBe(shown)
          expect(kept.has('offline_copy')).toBe(held !== undefined)
          if (!copy) continue
          if (server === 'answers' && !held?.waits) await copy.sync()
          expect((await copy.pendingEntries()).length > 0).toBe(held?.waits)
          if (changes && (await copy.get('profile', who))) {
            await copy.goOffline()
            await copy.update('profile', who, { first_name: 'Changed' })
            ;(held as { waits: boolean }).waits = true
          }
        }
      }),
      {
        examples: [
          [
            [
              { who: 'ann', server: 'answers', days: 7, age: 0, changes: false },
              { who: 'ann', server: 'is out of reach', days: 7, age: 8, changes: false },
            ],
          ],
          [
            [
              { who: 'ann', server: 'answers', days: 7, age: 0, changes: true },
              { who: 'ann', server: 'is out of reach', days: 7, age: 8, changes: false },
              { who: 'ann', server: 'answers', days: 7, age: 8, changes: false },
            ],
          ],
          [
            [
              { who: 'ann', server: 'answers', days: 7, age: 0, changes: true },
              { who: 'bob', server: 'is out of reach', days: 7, age: 0, changes: false },
              { who: 'bob', server: 'answers', days: 30, age: 0, changes: false },
            ],
          ],
        ],
      }
    )
  })

  it('is fetched again in another language as soon as nothing waits in it, and not before', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('en', 'tr', undefined), fc.boolean(), async (language, waits) => {
        const backend = syncBackend({ profile: [person('ann')] })
        const before = await signedInWithCopy(backend, 'ann')
        if (waits) {
          await before.goOffline()
          await before.update('profile', 'ann', { first_name: 'Changed' })
          await quiet()
        }
        backend.me = { id: 'ann', language, offline_days: 30 }
        await keepCopy()
        expect((await openNow()) === before).toBe(waits || language === 'en')
      }),
      {
        examples: [
          ['tr', true],
          ['tr', false],
          [undefined, false],
        ],
      }
    )
  })

  it('is left alone by an answer that came after its person signed out', async () => {
    await cleared()
    const backend = syncBackend({ profile: [person('ann')] })
    kept.set('session_token', 'of-ann')
    const asked = keepCopy()
    backend.me = { id: 'ann', language: 'en', offline_days: 30 }
    const real = global.fetch
    global.fetch = (async (...args: Parameters<typeof fetch>) => {
      kept.delete('session_token')
      return real(...args)
    }) as typeof fetch
    await asked
    expect(await openNow()).toBeNull()
    expect(kept.size).toBe(0)
  })

  it('syncs on once let in again, and past a phone that will not note the time or read what waits', async () => {
    const backend = syncBackend({ profile: [person('ann')] })
    const copy = await signedInWithCopy(backend, 'ann')
    const answer = backend.answer
    backend.answer = (call) => (call.path.startsWith('/v0/sync/') ? new Response('{}', { status: 401 }) : answer(call))
    await copy.sync()
    expect(copy.status().paused).toBe('unauthorized')
    backend.answer = answer
    await keepCopy()
    expect(copy.status().paused).toBeNull()

    secureStore.setItemAsync.mockRejectedValueOnce(new Error('The keychain is locked'))
    // Read twice after a change: by the shared package, then here.
    const full = new Error('The disk is full')
    jest.spyOn(copy, 'pendingEntries').mockRejectedValueOnce(full).mockRejectedValueOnce(full)
    await quiet()
    await copy.update('profile', 'ann', { first_name: 'Changed' })
    await copy.sync()
    expect(backend.row('profile', 'ann')?.first_name).toBe('Changed')
  })
})

describe('a name changed here and elsewhere', () => {
  const value = fc.constantFrom('A', 'B', 'C')
  const names = fc.record({ first_name: value, last_name: value }, { requiredKeys: [] })

  it('is asked about only when they ended up differing, and lands by itself otherwise', async () => {
    await fc.assert(
      fc.asyncProperty(names, names, async (mine, theirs) => {
        fc.pre(Object.keys(mine).length > 0)
        const start = { id: 'ann', first_name: 'A', last_name: 'A', username: null }
        const backend = syncBackend({ profile: [start] })
        const copy = await signedInWithCopy(backend, 'ann')
        backend.elsewhere('profile', 'ann', theirs)
        await copy.update('profile', 'ann', mine)
        await copy.sync()
        await quiet()
        await copy.sync()

        const now: Record<string, unknown> = { ...start, ...theirs }
        const fields = Object.entries(mine)
        const untouched = fields.every(([field]) => now[field] === 'A')
        const agreed = fields.every(([field, chosen]) => now[field] === chosen)
        const asks = !untouched && !agreed
        expect(await copy.pendingEntries({ state: 'conflict' })).toHaveLength(asks ? 1 : 0)
        expect(backend.row('profile', 'ann')).toEqual(asks ? now : { ...now, ...mine })
      }),
      {
        examples: [
          [{ first_name: 'B' }, { first_name: 'B' }],
          [{ first_name: 'B' }, { first_name: 'C' }],
          [{ first_name: 'B' }, { last_name: 'C' }],
        ],
      }
    )
  })
})

describe('signing out', () => {
  it('asks exactly when something would be lost, and goes by the answer', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('no copy', 'nothing', 'a change'), fc.nat(1), async (waits, pressed) => {
        const asked = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => buttons?.[pressed].onPress?.())
        asked.mockClear()
        const backend = syncBackend({ profile: [person('ann')] })
        if (waits === 'no copy') await cleared()
        else {
          const copy = await signedInWithCopy(backend, 'ann')
          await copy.goOffline()
          if (waits === 'a change') await copy.update('profile', 'ann', { first_name: 'Changed' })
          await quiet()
        }
        const goes = await maySignOut()
        expect(asked).toHaveBeenCalledTimes(waits === 'a change' ? 1 : 0)
        const styles = asked.mock.calls[0]?.[2]?.map(({ style }) => style) ?? ['destructive', 'destructive']
        expect(goes).toBe(styles[pressed] === 'destructive')
        await forgetCopy()
        expect(await openNow()).toBeNull()
        expect(kept.has('offline_copy') || kept.has('offline_synced_at')).toBe(false)
      }),
      {
        examples: [
          ['no copy', 0],
          ['nothing', 0],
          ['a change', 0],
          ['a change', 1],
        ],
      }
    )
  })
})

it("deletes the phone's database only after it closed, however long that takes", async () => {
  await fc.assert(
    fc.asyncProperty(fc.stringMatching(/^sync-[a-z0-9]{1,8}$/), fc.nat(3), async (name, wait) => {
      const did: string[] = []
      jest.mocked(SQLite.openDatabaseAsync).mockResolvedValue({
        closeAsync: async () => {
          await new Promise((settle) => setTimeout(settle, wait))
          did.push('closed')
        },
      } as unknown as SQLite.SQLiteDatabase)
      jest.mocked(SQLite.deleteDatabaseAsync).mockImplementation(async (file) => void did.push(file))
      void (await phoneDatabase.openDatabase(name)).close()
      await phoneDatabase.deleteDatabase(name)
      expect(did).toEqual(['closed', `${name}.db`])
    })
  )
})

it('hands a change to cancel to the copy, and takes one status alone for no answer', async () => {
  await fc.assert(
    fc.asyncProperty(fc.nat(), fc.boolean(), fc.integer({ min: 200, max: 599 }), async (seq, went, status) => {
      const discardPending = jest.fn(async () => went)
      expect(await cancelWaiting({ discardPending } as unknown as Parameters<typeof cancelWaiting>[0], seq)).toBe(went)
      expect(discardPending.mock.calls).toEqual([[seq]])
      expect(hadNoAnswer(new Response(null, { status }))).toBe(status === 503)
    })
  )
})
