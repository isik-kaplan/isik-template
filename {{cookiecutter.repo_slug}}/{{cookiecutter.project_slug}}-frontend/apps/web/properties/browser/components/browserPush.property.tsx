import { BrowserPushPanel } from '@/components/app-auth/BrowserPushPanel'
import { StorageChoices } from '@/components/app-legal/StorageChoices'

import {
  browserPushState,
  forgetBrowserPush,
  removeBrowserPush,
  renewBrowserPush,
  turnOnBrowserPush,
} from '@/lib/browserPush'
import { STORAGE_ITEMS } from '@/lib/storageDisclosure'

import { freshDom } from '../../support/dom'
import { toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const PUSH = STORAGE_ITEMS.find(({ choice }) => choice === 'push')!

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const bytes = fc.uint8Array({ minLength: 1, maxLength: 8 })
const endpoint = fc.webUrl({ validSchemes: ['https'] })
const permission = fc.constantFrom('default', 'granted', 'denied')

type World = {
  supported: boolean
  permission: string
  answer: string
  held: { endpoint: string; key: Uint8Array | null } | null
  backendKey: Uint8Array | null
  offline: boolean
  // Answered, but refused: a 500 for every request.
  broken: boolean
  // A subscription whose toJSON() leaves its endpoint and keys out.
  bare: boolean
}

const world = fc.record({
  supported: fc.boolean(),
  permission,
  answer: permission,
  held: fc.option(fc.record({ endpoint, key: fc.option(bytes, { nil: null }) }), { nil: null }),
  backendKey: fc.option(bytes, { nil: null }),
  offline: fc.boolean(),
  broken: fc.boolean(),
  bare: fc.boolean(),
})

// The rare corners 25 runs may miss: a working turn-on from the panel, and answers that say nothing.
const HELD = { endpoint: 'https://push.example/old', key: new Uint8Array([7]) }
const CALM: World = {
  supported: true,
  permission: 'default',
  answer: 'granted',
  held: null,
  backendKey: new Uint8Array([7]),
  offline: false,
  broken: false,
  bare: false,
}
const CORNERS: [World][] = [
  [CALM],
  [{ ...CALM, held: HELD, broken: true }],
  [{ ...CALM, bare: true }],
  [{ ...CALM, held: { ...HELD, key: null } }],
  [{ ...CALM, held: HELD }],
  [{ ...CALM, held: HELD, backendKey: null }],
]

const base64url = (key: Uint8Array) => Buffer.from(key).toString('base64url')

/** What a supported browser with this permission and subscription says it is. */
function stateOf(permission: string, held: World['held']) {
  if (permission === 'denied') return 'blocked'
  return held ? 'on' : 'off'
}

/** A browser and a backend as `w` says, recording what each was asked. */
function install(w: World) {
  const unsubscribed: string[] = []
  const subscribedWith: string[] = []
  const unregister = vi.fn(async () => true)
  let current = w.held
  const subscription = (held: { endpoint: string; key: Uint8Array | null }) => ({
    endpoint: held.endpoint,
    options: { applicationServerKey: held.key && held.key.slice().buffer },
    toJSON: () => (w.bare ? {} : { endpoint: held.endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      unsubscribed.push(held.endpoint)
      current = null
      return true
    },
  })
  const pushManager = {
    getSubscription: async () => current && subscription(current),
    subscribe: async ({ applicationServerKey }: { applicationServerKey: string }) => {
      subscribedWith.push(applicationServerKey)
      current = { endpoint: 'https://push.example/new', key: null }
      return subscription(current)
    },
  }
  const notification = {
    permission: w.permission,
    requestPermission: async () => (notification.permission = w.answer),
  }
  vi.unstubAllGlobals()
  if (w.supported) {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: async () => ({ pushManager, unregister }),
        register: async () => ({ pushManager }),
      },
    })
    vi.stubGlobal('PushManager', function PushManager() {})
    vi.stubGlobal('Notification', notification)
  } else {
    vi.stubGlobal('navigator', {})
  }
  const sent = vi.fn(async (input: RequestInfo | URL) => {
    const request = input as Request
    if (w.offline) throw new TypeError('Failed to fetch')
    if (w.broken) return json(500, {})
    const path = new URL(request.url).pathname
    if (path.endsWith('/web-push-key/')) {
      return json(200, { vapid_public_key: w.backendKey && base64url(w.backendKey) })
    }
    if (path.endsWith('/forget/')) return new Response(null, { status: 204 })
    return json(201, {})
  })
  vi.stubGlobal('fetch', sent)
  const asked = (method: string, ending = '/devices/') =>
    sent.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === method && new URL(request.url).pathname.endsWith(ending))
  return { unsubscribed, subscribedWith, asked, unregister }
}

describe('browser push', () => {
  test.prop([world], { examples: CORNERS })(
    'says what the browser says: unsupported, blocked, then on while subscribed',
    async (w) => {
      install(w)

      expect(await browserPushState()).toBe(w.supported ? stateOf(w.permission, w.held) : 'unsupported')
    }
  )

  test.prop([world, bytes], { examples: [[{ ...CALM, bare: true }, new Uint8Array([1])]] })(
    'turns on only once the browser allows it, with the key it was given',
    async (w, key) => {
      const browser = install({ ...w, supported: true, offline: false })

      const allowed = w.answer === 'granted'
      if (allowed && w.bare) {
        await expect(turnOnBrowserPush(base64url(key))).rejects.toThrow(TypeError)
        expect(browser.asked('POST')).toEqual([])
        return
      }
      if (allowed && w.broken) {
        await expect(turnOnBrowserPush(base64url(key))).rejects.toThrow('refused: 500')
        return
      }
      const state = await turnOnBrowserPush(base64url(key))

      const kept = w.held?.key && base64url(w.held.key) === base64url(key)
      expect(browser.subscribedWith).toEqual(allowed && !kept ? [base64url(key)] : [])
      const posted = await Promise.all(browser.asked('POST').map((request) => request.json()))
      const token = kept ? w.held?.endpoint : 'https://push.example/new'
      expect(posted).toEqual(allowed ? [{ platform: 'web', token, p256dh: 'p', auth: 'a' }] : [])
      expect(state).toBe(allowed ? 'on' : stateOf(w.answer, w.held))
    }
  )

  test.prop([world], { examples: CORNERS })(
    'unticked on the storage page, it is off and its worker gone, and the box says so',
    async (w) => {
      freshDom()
      const browser = install(w)
      const on = w.supported && stateOf(w.permission, w.held) === 'on'
      render(<StorageChoices items={[PUSH]} />)
      const box = screen.getByRole<HTMLInputElement>('checkbox', { name: `Allow ${PUSH.name}` })
      await vi.waitFor(() => expect([box.checked, box.disabled]).toEqual([on, !on]))
      if (on) {
        fireEvent.click(box)
        fireEvent.click(screen.getByRole('button', { name: 'Save' }))
        await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'))
        expect([box.checked, box.disabled]).toEqual([false, true])
        expect(browser.unsubscribed).toEqual([w.held!.endpoint])
        expect(browser.unregister).toHaveBeenCalledOnce()
      } else await expect(removeBrowserPush()).resolves.toBeUndefined()
    }
  )

  test.prop([world], { examples: CORNERS })(
    'signing out forgets exactly this browser and unsubscribes it, and never fails',
    async (w) => {
      const browser = install(w)

      await expect(forgetBrowserPush()).resolves.toBeUndefined()

      const forgot = await Promise.all(browser.asked('POST', '/forget/').map((request) => request.json()))
      const held = w.supported && w.held !== null
      expect(forgot).toEqual(held ? [{ platform: 'web', token: w.held?.endpoint }] : [])
      expect(browser.unsubscribed).toEqual(held ? [w.held?.endpoint] : [])
    }
  )

  test.prop([world], { examples: CORNERS })(
    'renews: keeps a subscription to the key in force, replaces any other',
    async (w) => {
      const browser = install({ ...w, offline: false })

      const renewed = renewBrowserPush()

      if (!w.supported || !w.held) {
        await renewed
        expect(browser.asked('GET', '/web-push-key/')).toEqual([])
        return
      }
      if (w.broken) {
        await renewed
        expect([browser.unsubscribed, browser.subscribedWith]).toEqual([[], []])
        return
      }
      const backendKey = w.backendKey
      const registers = backendKey !== null && !w.bare
      if (backendKey !== null && w.bare) await expect(renewed).rejects.toThrow(TypeError)
      else await renewed
      const same = backendKey !== null && w.held.key !== null && base64url(w.held.key) === base64url(backendKey)
      const posted = browser.asked('POST').map((request) => request.url)
      if (same) {
        expect(browser.unsubscribed).toEqual([])
        expect(posted.length).toBe(registers ? 1 : 0)
        return
      }
      expect(browser.unsubscribed).toEqual([w.held.endpoint])
      expect(browser.subscribedWith).toEqual(backendKey ? [base64url(backendKey)] : [])
      expect(posted.length).toBe(registers ? 1 : 0)
    }
  )

  test.prop([world, fc.option(bytes, { nil: null })], {
    examples: [
      [CALM, new Uint8Array([7])],
      [{ ...CALM, held: HELD }, new Uint8Array([7])],
      // Corners the 25 runs often miss: turning on where the backend refuses the browser, and a blocked one.
      [{ ...CALM, broken: true }, new Uint8Array([7])],
      [{ ...CALM, permission: 'denied' }, new Uint8Array([7])],
    ],
  })('the panel shows only with a key and push, and its button says what pressing it does', async (w, key) => {
    freshDom()
    const browser = install({ ...w, answer: 'granted' })
    render(<BrowserPushPanel pushKey={key && base64url(key)} />)

    const shown = key !== null && w.supported
    const blocked = w.permission === 'denied'
    if (!shown) {
      await vi.waitFor(() => expect(document.body.textContent).toBe(''))
      return
    }
    if (blocked) {
      await screen.findByText(/blocks notifications from this site/)
      expect(screen.queryByRole('button')).toBeNull()
      return
    }
    const on = w.held !== null
    fireEvent.click(await screen.findByRole('button', { name: on ? 'Turn off' : 'Turn on' }))
    if (!on && (w.offline || w.broken || w.bare)) {
      await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't change that. Try again."))
      return
    }
    await screen.findByRole('button', { name: on ? 'Turn on' : 'Turn off' })
    expect(browser.subscribedWith.length).toBe(on ? 0 : 1)
  })
})
