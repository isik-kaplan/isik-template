import {
  browserPushState,
  browserPushSupported,
  forgetBrowserPush,
  removeBrowserPush,
  renewBrowserPush,
  turnOffBrowserPush,
  turnOnBrowserPush,
} from '@/lib/browserPush'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = {
  registerDevice: vi.fn(),
  forgetDeviceByToken: vi.fn(),
  webPushKey: vi.fn(),
}
vi.mock('@/lib/apiClients', () => ({ createApi: () => api }))

// The key's bytes [251, 255] read as base64url "-_8": both the characters base64 itself writes otherwise.
const KEY = '-_8'
const KEY_BYTES = new Uint8Array([251, 255]).buffer

function subscriptionOf(endpoint: string, key: ArrayBuffer | null = KEY_BYTES) {
  return {
    endpoint,
    options: { applicationServerKey: key },
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn(async () => true),
  }
}

let subscribed: ReturnType<typeof subscriptionOf> | null
const pushManager = {
  getSubscription: vi.fn(async () => subscribed),
  subscribe: vi.fn(async () => (subscribed = subscriptionOf('https://push.example/new'))),
}
const serviceWorker = {
  getRegistration: vi.fn(async (): Promise<{ pushManager: typeof pushManager } | undefined> => ({ pushManager })),
  register: vi.fn(async () => ({ pushManager })),
}
const Notification = { permission: 'default', requestPermission: vi.fn(async () => 'granted') }

function supported() {
  vi.stubGlobal('navigator', { serviceWorker })
  vi.stubGlobal('PushManager', function PushManager() {})
  vi.stubGlobal('Notification', Notification)
}

describe('browserPush', () => {
  beforeEach(() => {
    subscribed = null
    Notification.permission = 'default'
    api.forgetDeviceByToken.mockResolvedValue({ response: { status: 204 } })
    api.webPushKey.mockResolvedValue({ data: { vapid_public_key: KEY } })
    api.registerDevice.mockResolvedValue({ response: { ok: true } })
    supported()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('needs a service worker, push and notifications', () => {
    expect(browserPushSupported()).toBe(true)
    vi.stubGlobal('navigator', {})
    expect(browserPushSupported()).toBe(false)
  })

  it('is unsupported where the browser has no push', async () => {
    vi.unstubAllGlobals()
    vi.stubGlobal('navigator', { serviceWorker })

    expect(await browserPushState()).toBe('unsupported')
  })

  it('is blocked once the person said no in the browser, else on while subscribed', async () => {
    expect(await browserPushState()).toBe('off')
    subscribed = subscriptionOf('https://push.example/a')
    expect(await browserPushState()).toBe('on')
    Notification.permission = 'denied'
    expect(await browserPushState()).toBe('blocked')
  })

  it('is off with no worker registered yet', async () => {
    serviceWorker.getRegistration.mockResolvedValueOnce(undefined)

    expect(await browserPushState()).toBe('off')
    expect(serviceWorker.getRegistration).toHaveBeenCalledWith('/')
  })

  it('turns on: asks, subscribes with the key and registers the subscription', async () => {
    expect(await turnOnBrowserPush(KEY)).toBe('on')

    expect(serviceWorker.register).toHaveBeenCalledWith('/push-sw.js')
    expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: KEY })
    expect(api.registerDevice).toHaveBeenCalledWith({
      platform: 'web',
      token: 'https://push.example/new',
      p256dh: 'p',
      auth: 'a',
    })
  })

  it('is removed with its worker, on the backend too', async () => {
    subscribed = subscriptionOf('https://push.example/a')
    const unregister = vi.fn(async () => true)
    serviceWorker.getRegistration.mockResolvedValueOnce({ pushManager, unregister } as never)

    await removeBrowserPush()

    expect(api.forgetDeviceByToken).toHaveBeenCalledWith({ platform: 'web', token: 'https://push.example/a' })
    expect(unregister).toHaveBeenCalledOnce()
  })

{%- if cookiecutter.offline != "excluded" %}
  it('leaves the worker to working offline while this browser keeps a copy', async () => {
    subscribed = subscriptionOf('https://push.example/a')
    const unregister = vi.fn(async () => true)
    serviceWorker.getRegistration.mockResolvedValueOnce({ pushManager, unregister } as never)
    window.localStorage.setItem('offline-copy', '{"user":"u1","language":"en","days":30}')

    await removeBrowserPush()
    window.localStorage.clear()

    expect(api.forgetDeviceByToken).toHaveBeenCalledOnce()
    expect(unregister).not.toHaveBeenCalled()
  })

{%- endif %}
  it('has nothing to remove with no worker registered', async () => {
    serviceWorker.getRegistration.mockResolvedValue(undefined)

    await expect(removeBrowserPush()).resolves.toBeUndefined()
    expect(api.forgetDeviceByToken).not.toHaveBeenCalled()
    serviceWorker.getRegistration.mockResolvedValue({ pushManager })
  })

  it('registers no subscription that leaves its keys out, and says so', async () => {
    pushManager.subscribe.mockResolvedValueOnce({ ...subscriptionOf(''), toJSON: () => ({}) } as never)

    await expect(turnOnBrowserPush(KEY)).rejects.toThrow(TypeError)
    expect(api.registerDevice).not.toHaveBeenCalled()
  })

  it('fails when the backend refuses the subscription, so the person is told', async () => {
    api.registerDevice.mockResolvedValue({ response: { ok: false, status: 400 } })

    await expect(turnOnBrowserPush(KEY)).rejects.toThrow('Registering this browser was refused: 400')
  })

  it('subscribes nothing when the person says no', async () => {
    Notification.requestPermission.mockImplementationOnce(async () => {
      Notification.permission = 'denied'
      return 'denied'
    })

    expect(await turnOnBrowserPush(KEY)).toBe('blocked')
    expect(pushManager.subscribe).not.toHaveBeenCalled()
  })

  it('turns off: unsubscribes this browser and forgets it on the backend by its endpoint', async () => {
    const mine = subscriptionOf('https://push.example/mine')
    subscribed = mine

    await turnOffBrowserPush()

    expect(mine.unsubscribe).toHaveBeenCalled()
    expect(api.forgetDeviceByToken).toHaveBeenCalledWith({ platform: 'web', token: 'https://push.example/mine' })
  })

  it('is off even when the backend could not be told, as the push service tells it later', async () => {
    const mine = subscriptionOf('https://push.example/mine')
    subscribed = mine
    api.forgetDeviceByToken.mockRejectedValue(new TypeError('offline'))

    await expect(turnOffBrowserPush()).resolves.toBeUndefined()
    expect(mine.unsubscribe).toHaveBeenCalled()
  })

  it('turns off nothing that was never on', async () => {
    await turnOffBrowserPush()
    vi.stubGlobal('navigator', {})
    await turnOffBrowserPush()

    expect(api.forgetDeviceByToken).not.toHaveBeenCalled()
  })

  it('forgets this browser at a sign-out', async () => {
    subscribed = subscriptionOf('https://push.example/mine')

    await forgetBrowserPush()

    expect(api.forgetDeviceByToken).toHaveBeenCalledWith({ platform: 'web', token: 'https://push.example/mine' })
  })

  it('never stops a sign-out', async () => {
    const mine = subscriptionOf('https://push.example/mine')
    mine.unsubscribe.mockRejectedValue(new Error('gone'))
    subscribed = mine

    await expect(forgetBrowserPush()).resolves.toBeUndefined()
  })

  it('renews a subscription to the same key by registering it for whoever is signed in', async () => {
    subscribed = subscriptionOf('https://push.example/mine')

    await renewBrowserPush()

    expect(api.registerDevice).toHaveBeenCalledWith(expect.objectContaining({ token: 'https://push.example/mine' }))
    expect(subscribed.unsubscribe).not.toHaveBeenCalled()
  })

  it('reads a key whose base64 is padded as the same key', async () => {
    // One byte, 0xfb: base64 "+w==", base64url "-w".
    subscribed = subscriptionOf('https://push.example/mine', new Uint8Array([251]).buffer)
    api.webPushKey.mockResolvedValue({ data: { vapid_public_key: '-w' } })

    await renewBrowserPush()

    expect(subscribed.unsubscribe).not.toHaveBeenCalled()
  })

  it('subscribes again to a changed key', async () => {
    const old = subscriptionOf('https://push.example/old', new Uint8Array([1]).buffer)
    subscribed = old
    Notification.permission = 'granted'

    await renewBrowserPush()

    expect(old.unsubscribe).toHaveBeenCalled()
    expect(api.registerDevice).toHaveBeenCalledWith(expect.objectContaining({ token: 'https://push.example/new' }))
  })

  it('ends a subscription with no key of its own', async () => {
    const old = subscriptionOf('https://push.example/old', null)
    subscribed = old

    await renewBrowserPush()

    expect(old.unsubscribe).toHaveBeenCalled()
  })

  it('ends the subscription once web push is off', async () => {
    const old = subscriptionOf('https://push.example/old')
    subscribed = old
    api.webPushKey.mockResolvedValue({ data: { vapid_public_key: null } })

    await renewBrowserPush()

    expect(old.unsubscribe).toHaveBeenCalled()
    expect(pushManager.subscribe).not.toHaveBeenCalled()
    expect(api.registerDevice).not.toHaveBeenCalled()
  })

  it('keeps the subscription while the backend does not answer the key', async () => {
    const mine = subscriptionOf('https://push.example/mine')
    subscribed = mine
    api.webPushKey.mockResolvedValue({ data: undefined })

    await renewBrowserPush()

    expect(mine.unsubscribe).not.toHaveBeenCalled()
    expect(api.registerDevice).not.toHaveBeenCalled()
  })

  it('renews nothing that was never subscribed, or where there is no push', async () => {
    await renewBrowserPush()
    vi.stubGlobal('navigator', {})
    await renewBrowserPush()

    expect(api.webPushKey).not.toHaveBeenCalled()
  })
})
