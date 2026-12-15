import { BrowserPushPanel } from '@/components/app-auth/BrowserPushPanel'

import { browserPushState, forgetBrowserPush, renewBrowserPush, turnOnBrowserPush } from '@/lib/browserPush'

import { freshDom } from '../../support/dom'
import { toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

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
  registered: boolean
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
  registered: fc.boolean(),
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
  registered: true,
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
      serviceWorker: { getRegistration: async () => ({ pushManager }), register: async () => ({ pushManager }) },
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
    if (path.endsWith('/web-push-key/')) return json(200, { key: w.backendKey && base64url(w.backendKey) })
    if (request.method === 'GET') {
      const mine = w.registered && w.held ? [{ id: 'here', token: w.held.endpoint }] : []
      return json(200, { results: [{ id: 'phone', token: 'a1b2' }, ...mine] })
    }
    if (request.method === 'DELETE') return new Response(null, { status: 204 })
    return json(201, {})
  })
  vi.stubGlobal('fetch', sent)
  const asked = (method: string) =>
    sent.mock.calls.map(([input]) => input as Request).filter((request) => request.method === method)
  return { unsubscribed, subscribedWith, asked }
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
      if (allowed && w.broken) {
        await expect(turnOnBrowserPush(base64url(key))).rejects.toThrow('refused: 500')
        return
      }
      const state = await turnOnBrowserPush(base64url(key))

      expect(browser.subscribedWith).toEqual(allowed ? [base64url(key)] : [])
      const posted = await Promise.all(browser.asked('POST').map((request) => request.json()))
      const token = w.bare ? '' : 'https://push.example/new'
      expect(posted).toEqual(
        allowed ? [{ platform: 'web', token, p256dh: w.bare ? '' : 'p', auth: w.bare ? '' : 'a' }] : []
      )
      expect(state).toBe(allowed ? 'on' : stateOf(w.answer, w.held))
    }
  )

  test.prop([world], { examples: CORNERS })(
    'signing out forgets exactly this browser and unsubscribes it, and never fails',
    async (w) => {
      const browser = install(w)

      await expect(forgetBrowserPush()).resolves.toBeUndefined()

      const forgot = browser.asked('DELETE').map((request) => new URL(request.url).pathname)
      const reachable = w.supported && w.held !== null && !w.offline
      expect(forgot).toEqual(
        reachable && w.registered && !w.broken ? [expect.stringMatching(/\/devices\/here\/$/)] : []
      )
      expect(browser.unsubscribed).toEqual(reachable ? [w.held?.endpoint] : [])
    }
  )

  test.prop([world], { examples: CORNERS })(
    'renews: keeps a subscription to the key in force, replaces any other',
    async (w) => {
      const browser = install({ ...w, offline: false })

      await renewBrowserPush()

      if (!w.supported || !w.held) {
        expect(browser.asked('GET')).toEqual([])
        return
      }
      const backendKey = w.broken ? null : w.backendKey
      const same = backendKey !== null && w.held.key !== null && base64url(w.held.key) === base64url(backendKey)
      const posted = browser.asked('POST').map((request) => request.url)
      if (same) {
        expect(browser.unsubscribed).toEqual([])
        expect(posted.length).toBe(1)
        return
      }
      expect(browser.unsubscribed).toEqual([w.held.endpoint])
      const again = backendKey !== null && w.answer === 'granted'
      expect(browser.subscribedWith).toEqual(again ? [base64url(backendKey as Uint8Array)] : [])
      expect(posted.length).toBe(again ? 1 : 0)
    }
  )

  test.prop([world, fc.option(bytes, { nil: null })], {
    examples: [
      [CALM, new Uint8Array([7])],
      [{ ...CALM, held: HELD }, new Uint8Array([7])],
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
    if (w.offline || (w.broken && !on)) {
      await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't change that. Try again."))
      return
    }
    await screen.findByRole('button', { name: on ? 'Turn on' : 'Turn off' })
    expect(browser.subscribedWith.length).toBe(on ? 0 : 1)
  })
})
