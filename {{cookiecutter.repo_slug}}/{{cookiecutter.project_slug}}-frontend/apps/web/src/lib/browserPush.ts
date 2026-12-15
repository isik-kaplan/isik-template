import { createApi } from './apiClients'
import { apiOrigin } from './apiOrigin'

export const PUSH_WORKER = '/push-sw.js'

export type BrowserPush = 'unsupported' | 'blocked' | 'off' | 'on'

export function browserPushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window
}

async function subscription(): Promise<PushSubscription | null> {
  const worker = await navigator.serviceWorker.getRegistration('/')
  return (await worker?.pushManager.getSubscription()) ?? null
}

/** Whether this browser takes pushes now. Blocked only when the person said no in the browser itself. */
export async function browserPushState(): Promise<BrowserPush> {
  if (!browserPushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return (await subscription()) ? 'on' : 'off'
}

function base64url(key: ArrayBuffer | null): string {
  return btoa(String.fromCharCode(...new Uint8Array(key ?? new ArrayBuffer(0))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

async function register(subscribed: PushSubscription): Promise<void> {
  const { endpoint, keys } = subscribed.toJSON()
  const { response } = await createApi(apiOrigin()).registerDevice({
    platform: 'web',
    token: endpoint ?? '',
    p256dh: keys?.p256dh ?? '',
    auth: keys?.auth ?? '',
  })
  // Kept subscribed: the next signed-in start registers it again.
  if (!response.ok) throw new Error(`Registering this browser was refused: ${response.status}`)
}

/** Asks the browser, subscribes with the backend's key and registers the subscription. */
export async function turnOnBrowserPush(key: string): Promise<BrowserPush> {
  if ((await Notification.requestPermission()) !== 'granted') return browserPushState()
  const worker = await navigator.serviceWorker.register(PUSH_WORKER)
  await register(await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  return 'on'
}

/** Forgets this browser on the backend while still signed in, and unsubscribes it, which a push service then
 *  answers 410 to should the backend still have it. */
export async function turnOffBrowserPush(): Promise<void> {
  if (!browserPushSupported()) return
  const subscribed = await subscription()
  if (!subscribed) return
  const api = createApi(apiOrigin())
  const { data } = await api.devices()
  const device = data?.results.find((row) => row.token === subscribed.endpoint)
  if (device) await api.forgetDevice(device.id)
  await subscribed.unsubscribe()
}

/** Before signing out, so the next person here doesn't get this one's pushes. Never stops the sign-out. */
export async function forgetBrowserPush(): Promise<void> {
  await turnOffBrowserPush().catch(() => undefined)
}

/** At each signed-in start, as the mobile app does: whoever signed in here takes this browser's pushes, and a
 *  changed key, or web push turned off, ends the old subscription. */
export async function renewBrowserPush(): Promise<void> {
  if (!browserPushSupported()) return
  const subscribed = await subscription()
  if (!subscribed) return
  const { data } = await createApi(apiOrigin()).webPushKey()
  const key = data?.key ?? null
  if (key && base64url(subscribed.options.applicationServerKey) === key) return register(subscribed)
  await subscribed.unsubscribe()
  if (key) await turnOnBrowserPush(key)
}
