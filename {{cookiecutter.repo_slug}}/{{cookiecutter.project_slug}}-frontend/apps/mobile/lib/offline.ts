import { useSyncExternalStore } from 'react'

import { type DeviceCopy, isPastKeeping, openDeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { getApi } from './api'
import { apiOrigin } from './config'
import './crypto'
import i18n from './i18n'
import { UNREACHABLE_STATUS, sessionHeaders } from './session'
import { type Entry, createMutex, createSQLiteAdapter, expoSQLite } from '@isikk/core/sync'
import * as SecureStore from 'expo-secure-store'
import * as SQLite from 'expo-sqlite'
import { Alert, AppState } from 'react-native'

/** Whose copy this phone holds, for how many days, in which language, and the session it belongs to. */
type Held = { user: string; days: number; language: string; session: string | undefined }

const HELD_KEY = 'offline_copy'
// The engine forgets when it last synced once it is closed, and how long a copy is kept counts from then.
const SYNCED_KEY = 'offline_synced_at'

const sqlite = expoSQLite(SQLite)
let closing: Promise<void> | undefined
const adapter = createSQLiteAdapter({
  async openDatabase(name) {
    const database = await sqlite.openDatabase(name)
    return { ...database, close: () => (closing = database.close()) }
  },
  // The engine doesn't wait for its close, and expo-sqlite refuses to delete an open database.
  async deleteDatabase(name) {
    await closing
    await sqlite.deleteDatabase(name)
  },
})

let current: DeviceCopy | null = null
const listeners = new Set<() => void>()

function show(copy: DeviceCopy | null): void {
  current = copy
  for (const listener of listeners) listener()
}

function listen(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The signed-in person's copy on this phone; null while there is none. */
export function useDeviceCopy(): DeviceCopy | null {
  return useSyncExternalStore(listen, () => current)
}

// Not signedInFetch: the engine needs a request that got no answer to throw, and it asks behind whatever is open,
// so nothing it hears may lead to another screen.
const syncFetch: typeof fetch = async (input, init) =>
  fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), ...(await sessionHeaders()) } })

const openFor = (user: string) =>
  openDeviceCopy({
    adapter,
    user,
    baseUrl: apiOrigin(),
    fetch: syncFetch,
    foreground: (onForeground) => {
      const subscription = AppState.addEventListener('change', (state) => state === 'active' && onForeground())
      return () => subscription.remove()
    },
  })

/** A change whose first answer got lost is refused as a conflict with itself: sent again, it goes through. */
async function settleAgreed(copy: DeviceCopy): Promise<void> {
  const conflicts = (await copy.pendingEntries({ state: 'conflict' })) as Required<Entry>[]
  for (const { seq, body, conflict } of conflicts)
    if (Object.entries(body).every(([field, value]) => conflict.current[field] === value)) await copy.keepMine(seq)
}

async function open(user: string): Promise<DeviceCopy> {
  if (current) return current
  const copy = await openFor(user)
  let noted: number | null = null
  copy.subscribeStatus(() => {
    const { lastSyncedAt } = copy.status()
    if (lastSyncedAt === noted) return
    noted = lastSyncedAt
    void SecureStore.setItemAsync(SYNCED_KEY, String(lastSyncedAt)).catch(() => undefined)
  })
  copy.subscribe(() => void settleAgreed(copy).catch(() => undefined))
  copy.start()
  show(copy)
  return copy
}

function close(): void {
  current?.close()
  show(null)
}

async function heldCopy(): Promise<Held | undefined> {
  const stored = await SecureStore.getItemAsync(HELD_KEY)
  return stored ? JSON.parse(stored) : undefined
}

async function remove({ user }: Held): Promise<void> {
  const copy = current ?? (await openFor(user))
  show(null)
  await copy.wipe({ force: true })
  await SecureStore.deleteItemAsync(HELD_KEY)
  await SecureStore.deleteItemAsync(SYNCED_KEY)
}

const sessionNow = async (): Promise<string | undefined> => Object.values(await sessionHeaders())[0]

const isPast = async ({ days }: Held) => isPastKeeping(Number(await SecureStore.getItemAsync(SYNCED_KEY)), days)

const unsent = (copy: DeviceCopy) => copy.status().pending + copy.status().dead

// One at a time: signing out and coming back to the app may both change what is held.
const inTurn = createMutex()

/** Opens this person's copy if they may have one, and deletes one they may not: a former person's, one past its days
 *  with nothing waiting in it, or any while working offline is off. */
export async function keepCopy(): Promise<void> {
  const session = await sessionNow()
  await inTurn(async () => {
    const held = await heldCopy()
    // Another session's is somebody else's until the server says who this is.
    if (held && held.session === session && !(await isPast(held))) await open(held.user)
    else close()
  })
  const { data: me, response } = await getApi().me()
  await inTurn(async () => {
    // Signed out, or somebody else in, while it was asked.
    if ((await sessionNow()) !== session) return
    let held = await heldCopy()
    if (!me) {
      if (!held || held.session !== session || !hadNoAnswer(response) || !(await isPast(held))) return
      // Past its days it goes, unless something waits in it: nobody's change is lost without a word.
      if (!unsent(await open(held.user))) await remove(held)
      return
    }
    const days = me.offline_days
    const language = me.language ?? ''
    // The inbox comes in the language it was asked for in, so it is fetched again, once nothing waits here.
    const retold = held?.language !== language && current !== null && !unsent(current)
    if (held && (held.user !== me.id || days === null || retold)) {
      await remove(held)
      held = undefined
    }
    if (days === null) return
    if (!held) await SecureStore.setItemAsync(SYNCED_KEY, String(Date.now()))
    const next: Held = { user: me.id, days, language: held?.language ?? language, session }
    await SecureStore.setItemAsync(HELD_KEY, JSON.stringify(next))
    const copy = await open(me.id)
    // What waits in a copy kept past its days is still sent, so it comes back online rather than going.
    if (await isPast(next)) await copy.goOnline()
    // Stopped by a session that had run out, or a server that had this off.
    if (copy.status().paused) copy.resume()
  })
}

/** Deletes this phone's copy, with whatever waits in it. */
export function forgetCopy(): Promise<void> {
  return inTurn(async () => {
    const held = await heldCopy()
    if (held) await remove(held)
  })
}

/** Whether to go on signing out. Asked first while changes wait on this phone, as they go with its copy. */
export async function maySignOut(): Promise<boolean> {
  if (!current || !unsent(current)) return true
  return new Promise((answer) =>
    Alert.alert(
      i18n.t('offlineSignOutHeading'),
      i18n.t('offlineSignOutBody'),
      [
        { text: i18n.t('offlineSignOutStay'), style: 'cancel', onPress: () => answer(false) },
        { text: i18n.t('offlineSignOutLeave'), style: 'destructive', onPress: () => answer(true) },
      ],
      { cancelable: false }
    )
  )
}

/** Whether a request never reached the server, which is when a change may wait on the phone. */
export function hadNoAnswer(response: Response): boolean {
  return response.status === UNREACHABLE_STATUS
}

/** Takes back a change that waits. False when it no longer does: it is being sent, or was. */
export function cancelWaiting(copy: DeviceCopy, seq: number): Promise<boolean> {
  return copy.discardPending(seq)
}
