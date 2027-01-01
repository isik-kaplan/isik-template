import { cleanup } from '@testing-library/react'
import fc from 'fast-check'
import { afterEach, beforeEach, vi } from 'vitest'

{% if cookiecutter.legal_documents != "excluded" -%}
// The backend's list, which needs a request; a test of fewer, none or a failed answer sets its own.
vi.mock('@/lib/legalDocumentList', async () => (await import('@/__tests__/support/legalDocumentList')).standIn())

{% endif -%}
// next/font is compiled by Next, never run, so every test stands in for the fonts it would build.
vi.mock('@/app/fonts', () => ({ geist: { variable: 'geist-font' }, newsreader: { variable: 'newsreader-font' } }))

// 50 runs for a developer and for CI alike: a number that differs between the two is one nobody can
// reason about, and a counterexample found only in a deeper run is one the gate never had. At 25, about one run of
// the suite in twenty drew none of some case and fell short of 100% coverage.
// FC_SEED replays one seed across the whole suite, to check the coverage gate holds whatever the draws.
fc.configureGlobal({ numRuns: 50, ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : {}) })

{% if cookiecutter.social_login != "excluded" -%}
// Whatever SOCIAL_LOGIN__ONLY and __ENABLED the environment holds; a test without passwords mocks @/lib/passwords.
process.env.{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY = 'false'
process.env.{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED = 'true'

{% endif -%}
// Every feature switch on, whatever the environment holds, as the backend's tests have them: a project generated with
// one off still has its code, which these properties reach - legal documents too where the bake chose none, since
// a document can be declared later and the tests bring their own. A test of one off mocks the config.
{% if cookiecutter.legal_documents != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.__attachments != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__ATTACHMENTS__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.billing != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__BILLING__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.personal_access_tokens != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.impersonation != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__IMPERSONATION__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__INVITATIONS__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.webhooks != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED = 'true'
{% endif -%}
{% if cookiecutter.phone != "excluded" -%}
process.env.{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED = 'true'
{% endif %}
// With globals: false testing-library's auto-cleanup never registers. Once per property, not per example.
afterEach(() => {
  cleanup()
})

// jsdom has no canvas, and only logs that; support/canvas.ts is one for the properties of what is painted.
if (typeof window !== 'undefined') HTMLCanvasElement.prototype.getContext = () => null

// jsdom has no matchMedia, which next-themes and sonner call on mount. Guarded: the server project has no window.
if (typeof window !== 'undefined')
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList

vi.mock('next/headers', async () => {
  const { requestHeaders, cookieJar } = await import('./support/requests')
  return { headers: () => Promise.resolve(requestHeaders.value), cookies: () => Promise.resolve(cookieJar) }
})

vi.mock('sonner', async () => {
  const { toast } = await import('./support/requests')
  return { toast, Toaster: () => null }
})

vi.mock('next/navigation', async (original) => {
  const { NOT_FOUND, REDIRECT, navigation } = await import('./support/requests')
  return {
    ...(await original<typeof import('next/navigation')>()),
    useRouter: () => ({
      push: navigation.push,
      back: navigation.back,
      refresh: navigation.refresh,
      replace: navigation.replace,
    }),
    usePathname: () => navigation.pathname,
    useSearchParams: () => navigation.searchParams,
    notFound: navigation.notFound,
    redirect: navigation.redirect,
    unstable_rethrow: (error: unknown) => {
      if (error instanceof Error && (error.message === NOT_FOUND || error.message.startsWith(REDIRECT))) throw error
    },
  }
})

// Once per property: fast-check runs all 50 examples inside one test, so an example starts holding
// whatever the one before it left. A property that needs a clean holder resets it at the top of its predicate.
beforeEach(async () => {
  const { requestHeaders, requestCookies, navigation, toast } = await import('./support/requests')
  requestHeaders.value = new Headers()
  requestCookies.value = {}
  for (const spy of [navigation.push, navigation.refresh, navigation.replace, navigation.notFound, navigation.redirect])
    spy.mockClear()
  navigation.searchParams = new URLSearchParams()
  navigation.pathname = '/'
  for (const spy of [toast.success, toast.error, toast.info]) spy.mockClear()
})

// connection() wants a request scope Next opens and vitest doesn't; it only marks the render dynamic.
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  connection: async () => {},
}))

// base-ui measures and points at elements jsdom never lays out; these stand in so its controls can be operated.
if (typeof document !== 'undefined' && !document.elementFromPoint) document.elementFromPoint = () => null

type Measurable = { getClientRects?: () => DOMRectList; getBoundingClientRect?: () => DOMRect }
for (const prototype of [globalThis.Text?.prototype, globalThis.Range?.prototype] as (Measurable | undefined)[]) {
  if (prototype && !prototype.getClientRects) {
    prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
    prototype.getBoundingClientRect = () => new DOMRect()
  }
}

if (typeof window !== 'undefined' && !window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      Object.assign(this, { pointerId: init.pointerId ?? 1, pointerType: init.pointerType ?? 'mouse' })
    }
  } as unknown as typeof window.PointerEvent
}

// ProseMirror measures a selection to scroll it into view; jsdom draws nothing, so a range measures empty.
if (typeof window !== 'undefined') {
  Range.prototype.getClientRects ??= () =>
    ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
}

// jsdom lays nothing out, so there is nowhere to scroll.
if (typeof window !== 'undefined') Element.prototype.scrollIntoView ??= () => {}
