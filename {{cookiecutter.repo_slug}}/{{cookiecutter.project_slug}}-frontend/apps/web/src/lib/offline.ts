import { type DeviceCopy, openDeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { apiOrigin } from './apiOrigin'
import { PUSH_WORKER } from './browserPush'
import { OFFLINE_COPY, readKept, writeKept } from './offlineKept'
import { createDjangoFetch } from '@isikk/core'
import { createIndexedDBAdapter } from '@isikk/core/sync'

/** The page that works without internet. public/push-sw.js opens it when another page can't be reached. */
export const OFFLINE_PATH = '/offline'
/** Where that page and its files are stored; push-sw.js names it too. */
export const PAGE_CACHE = 'offline-page'

/** Whether this browser can hold a copy and open it without internet. */
export function canKeepCopy(): boolean {
  return 'indexedDB' in window && 'caches' in window && 'serviceWorker' in navigator
}

/** Opens somebody's copy. Its own fetch: a session that ended pauses it, rather than sending the page to sign in. */
export function openCopy(user: string): Promise<DeviceCopy> {
  const baseUrl = apiOrigin()
  return openDeviceCopy({
    adapter: createIndexedDBAdapter(),
    user,
    baseUrl,
    fetch: createDjangoFetch({ baseUrl }) as typeof fetch,
  })
}

// Named both in the page's tags, from the root, and in what it streams, from /_next/.
const PAGE_FILES = /static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g

/** Stores the offline page and the files it names, once a day. Asked for signed out, so it holds nobody's data. */
export async function storeOfflinePage(language: string): Promise<void> {
  const kept = readKept()
  const page = new Date().toISOString().slice(0, 10)
  if (!kept || kept.page === page) return
  const answer = await fetch(OFFLINE_PATH, { credentials: 'omit', headers: { 'Accept-Language': language } })
  if (!answer.ok || answer.redirected) return
  const named = (await answer.clone().text()).match(PAGE_FILES) ?? []
  const files = new Set(named.map((file) => `/_next/${file}`))
  const cache = await caches.open(PAGE_CACHE)
  await cache.addAll([...files])
  await cache.put(OFFLINE_PATH, answer)
  // An earlier release's files, once the page naming them is replaced.
  for (const { url } of await cache.keys()) {
    const { pathname } = new URL(url)
    if (pathname !== OFFLINE_PATH && !files.has(pathname)) await cache.delete(url)
  }
  // Read again: a sync may have ended meanwhile, or the copy been turned off.
  const now = readKept()
  if (now) writeKept({ ...now, page })
}

/** Takes the worker both push and offline use; browserPush.ts leaves it while a copy is kept. */
export function registerWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(PUSH_WORKER)
}

/** Deletes somebody's copy with everything still waiting in it, and the page that shows it. */
export async function dropCopy(user: string): Promise<void> {
  window.localStorage.removeItem(OFFLINE_COPY)
  // The engine's own name for it.
  await createIndexedDBAdapter().deleteDatabase(`sync-${user}`)
  await caches.delete(PAGE_CACHE)
  const registration = await navigator.serviceWorker.getRegistration('/')
  if (registration && !(await registration.pushManager.getSubscription())) await registration.unregister()
}

/** Leaves a change to be sent once there is internet. False where there is no copy to leave it in. */
export async function sendLater(
  copy: DeviceCopy | null,
  write: (copy: DeviceCopy) => Promise<unknown>
): Promise<boolean> {
  if (!copy) return false
  try {
    await write(copy)
    return true
  } catch {
    return false
  }
}
