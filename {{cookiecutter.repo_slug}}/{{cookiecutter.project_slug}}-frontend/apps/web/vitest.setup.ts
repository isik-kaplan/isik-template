import { cleanup } from '@testing-library/react'
import { afterEach, expect, vi } from 'vitest'

{% if cookiecutter.legal_documents != "excluded" -%}
// The backend's list, which needs a request; a test of fewer, none or a failed answer sets its own.
vi.mock('@/lib/legalDocumentList', async () => (await import('@/__tests__/support/legalDocumentList')).standIn())

{% endif -%}
// next/font is compiled by Next, never run, so every test stands in for the fonts it would build.
vi.mock('@/app/fonts', () => ({ geist: { variable: 'geist-font' }, newsreader: { variable: 'newsreader-font' } }))

{% if cookiecutter.social_login != "excluded" -%}
// Whatever SOCIAL_LOGIN__ONLY the environment holds; a test without passwords mocks @/lib/passwords.
process.env.{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY = 'false'

{% endif -%}
// React only logs a list whose rows it can't tell apart; here it fails the test that drew one. Kept until the test
// is over, since throwing while React draws takes the whole run down.
const { error } = console
const keyless: string[] = []
console.error = (...said: unknown[]) => {
  if (/unique "key" prop|with the same key/.test(String(said[0]))) keyless.push(said.map(String).join(' '))
  error(...said)
}

// With globals: false testing-library's auto-cleanup never registers, so it is wired up here.
afterEach(() => {
  cleanup()
  expect(keyless.splice(0)).toEqual([])
})

// jsdom has no matchMedia, which next-themes and sonner call on mount. Guarded: the server project has no window.
if (typeof window !== 'undefined')
  window.matchMedia ??= (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })

// ProseMirror measures a selection to scroll it into view; jsdom draws nothing, so a range measures empty.
if (typeof window !== 'undefined') {
  Range.prototype.getClientRects ??= () =>
    ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  // And maps a click to a position by asking what is under the pointer, which jsdom never knows.
  document.elementFromPoint ??= () => null
}

// jsdom has no canvas, and only logs that; support/canvas.ts is one for the tests of what is painted.
if (typeof window !== 'undefined') HTMLCanvasElement.prototype.getContext = () => null

// jsdom lays nothing out, so there is nowhere to scroll.
if (typeof window !== 'undefined') Element.prototype.scrollIntoView ??= () => {}
