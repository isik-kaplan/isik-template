import { createApi } from './apiClients'
import { apiOrigin } from './apiOrigin'
{%- if cookiecutter.offline != "excluded" %}
import { readKept } from './offlineKept'
{%- endif %}
import {
  type WebPushDevice,
  type WebPushState,
  renewWebPush,
  subscribeWebPush,
  unsubscribeWebPush,
  webPushState,
  webPushSupported,
} from '@isikk/core/webpush'

export const PUSH_WORKER = '/push-sw.js'

export type BrowserPush = WebPushState

export const browserPushSupported = webPushSupported

async function worker(): Promise<ServiceWorkerRegistration | undefined> {
  return browserPushSupported() ? navigator.serviceWorker.getRegistration('/') : undefined
}

/** Whether this browser takes pushes now. Blocked only when the person said no in the browser itself. */
export async function browserPushState(): Promise<BrowserPush> {
  return webPushState(await worker())
}

async function register(device: WebPushDevice): Promise<void> {
  const { response } = await createApi(apiOrigin()).registerDevice(device)
  // Kept subscribed: the next signed-in start registers it again.
  if (!response.ok) throw new Error(`Registering this browser was refused: ${response.status}`)
}

/** Asks the browser, subscribes with the backend's key and registers the subscription. */
export async function turnOnBrowserPush(key: string): Promise<BrowserPush> {
  if ((await Notification.requestPermission()) !== 'granted') return browserPushState()
  await register(await subscribeWebPush(await navigator.serviceWorker.register(PUSH_WORKER), key))
  return 'on'
}

/** Unsubscribes this browser and forgets it on the backend. Should that request not get through, the push service
 *  answers the backend's next push with a 410, which forgets it then. */
export async function turnOffBrowserPush(): Promise<void> {
  const token = await unsubscribeWebPush(await worker())
  if (!token) return
  const api = createApi(apiOrigin())
  await api.forgetDeviceByToken({ platform: 'web', token }).catch(() => undefined)
}

/** Turns pushes off here and takes the worker out of the browser too. */
export async function removeBrowserPush(): Promise<void> {
  const registration = await worker()
  await turnOffBrowserPush()
{%- if cookiecutter.offline != "excluded" %}
  // Without internet, the same worker opens the offline page.
  if (!readKept()) await registration?.unregister()
{%- else %}
  await registration?.unregister()
{%- endif %}
}

/** Before signing out, so the next person here doesn't get this one's pushes. Never stops the sign-out. */
export async function forgetBrowserPush(): Promise<void> {
  await turnOffBrowserPush().catch(() => undefined)
}

/** At each signed-in start, as the mobile app does: whoever signed in here takes this browser's pushes, and a
 *  changed key, or web push turned off, ends the old subscription. A backend that doesn't answer changes nothing. */
export async function renewBrowserPush(): Promise<void> {
  const registration = await worker()
  if (!(await registration?.pushManager.getSubscription())) return
  const { data } = await createApi(apiOrigin()).webPushKey()
  if (!data) return
  const device = await renewWebPush(registration, data.vapid_public_key)
  if (device) await register(device)
}
