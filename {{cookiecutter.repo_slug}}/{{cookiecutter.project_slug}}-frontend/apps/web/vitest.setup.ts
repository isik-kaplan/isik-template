import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

{% if cookiecutter.legal_documents != "excluded" -%}
// Whatever documents the bake chose; a test of fewer, none or a moved one mocks @/legal/documents.json itself.
vi.mock('@/legal/documents.json', async () => await import('@/__tests__/support/legalDocuments.json'))

{% endif -%}
// next/font is compiled by Next, never run, so every test stands in for the fonts it would build.
vi.mock('@/app/fonts', () => ({ geist: { variable: 'geist-font' }, newsreader: { variable: 'newsreader-font' } }))

{% if cookiecutter.social_login != "excluded" -%}
// Whatever SOCIAL_LOGIN__ONLY the environment holds; a test without passwords mocks @/lib/passwords.
process.env.{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY = 'false'

{% endif -%}
// With globals: false testing-library's auto-cleanup never registers, so it is wired up here.
afterEach(() => {
  cleanup()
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
