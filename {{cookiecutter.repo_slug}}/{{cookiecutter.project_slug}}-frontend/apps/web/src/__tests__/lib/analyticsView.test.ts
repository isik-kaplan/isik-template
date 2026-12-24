import { COUNTED_PAGES, OTHER_PAGE, countedPage, viewOf } from '@/lib/analyticsView'

import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const APP = join(import.meta.dirname, '../../app')

/** Every page the app has outside the admin, spelled as COUNTED_PAGES spells it. */
function appPages(directory = ''): string[] {
  return readdirSync(join(APP, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) return path === '/admin' ? [] : appPages(path)
    if (entry.name !== 'page.tsx') return []
    return [directory.replace(/\/\([^)]+\)/g, '').replace(/\[([^\]]+)\]/g, ':$1') || '/']
  })
}

const SECRET = 'S3cret-key:4f0c'

afterEach(() => {
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

// Naming these would tell another company which visitors are children.
const NEVER_NAMED = ['/auth/age', '/auth/too-young']

describe('COUNTED_PAGES', () => {
  it('is every page of the app and nothing else, but for those that say how old somebody is', () => {
    expect([...COUNTED_PAGES, ...NEVER_NAMED].sort()).toEqual(appPages().sort())
    expect(NEVER_NAMED.map(countedPage)).toEqual([OTHER_PAGE, OTHER_PAGE])
  })
})

describe('countedPage', () => {
  it.each(COUNTED_PAGES)('names %s by its own pattern, with no variable part of its address', (page) => {
    const path = page.replace(/:\w+/g, SECRET)

    expect(countedPage(path)).toBe(page)
    expect(countedPage(path)).not.toContain(SECRET)
  })

  it.each([
    `/auth/password-reset/${SECRET}/extra`,
    `/auth/password-reset/${SECRET}/`,
    `/auth/verify-email/${SECRET}/${SECRET}`,
    `/auth/verify-emails/${SECRET}`,
    `/x/auth/password-reset/${SECRET}`,
    `/${SECRET}`,
    '',
  ])('says nothing of an address it does not know: %s', (path) => {
    expect(countedPage(path)).toBe(OTHER_PAGE)
    expect(OTHER_PAGE).toBe('/other')
  })
})

describe('viewOf', () => {
  it.each(COUNTED_PAGES)('carries no key, query or fragment of %s', (page) => {
    const path = page.replace(/:\w+/g, SECRET)
    window.history.replaceState(null, '', `${path}?next=${SECRET}&email=a@example.test#${SECRET}`)
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${window.location.origin}/auth/invitation/${SECRET}`)

    expect(viewOf(path)).toEqual({ origin: window.location.origin, page, referrer: `${window.location.origin}/` })
  })

  it.each([
    ['', ''],
    ['https://search.example/results?q=a#b', 'https://search.example/'],
    ['http://search.example?q=a', 'http://search.example/'],
    ['https://search.example:8443#q', 'https://search.example:8443/'],
    ['android-app://https://com.example/key', ''],
  ])('names the site that linked here by its origin alone: "%s"', (referrer, named) => {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)

    expect(viewOf('/').referrer).toBe(named)
  })
})
