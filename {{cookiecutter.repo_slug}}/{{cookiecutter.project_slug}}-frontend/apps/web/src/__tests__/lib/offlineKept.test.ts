import { OFFLINE_COPY, forgetSignedOut, hasSignedOut, readKept, saySignedOut, writeKept } from '@/lib/offlineKept'

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('readKept', () => {
  it('reads back what was written, under the name the disclosure lists', () => {
    const kept = { user: 'u1', language: 'en', days: 30, synced: 5, page: '2026-01-01' }
    writeKept(kept)
    expect(readKept()).toEqual(kept)
    expect(JSON.parse(String(window.localStorage.getItem('offline-copy')))).toEqual(kept)
    expect(OFFLINE_COPY).toBe('offline-copy')
  })

  it.each([[null], ['nonsense'], ['null'], ['{"user":"u1"}'], ['{"days":3}'], ['{"user":1,"days":3}']])(
    'is nothing where the browser holds %s',
    (held) => {
      if (held !== null) window.localStorage.setItem(OFFLINE_COPY, held)
      expect(readKept()).toBeNull()
    }
  )

  it('is nothing where the browser refuses to say', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied')
    })
    expect(readKept()).toBeNull()
  })
})

describe('having signed out on either host', () => {
  it('is told to both for as long as a copy may be kept, by who it was', () => {
    const written: string[] = []
    let held = 'csrftoken=x; offline-signed-out=u1'
    vi.spyOn(document, 'cookie', 'set').mockImplementation((cookie) => void written.push(cookie))
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => held)

    saySignedOut('u1')
    forgetSignedOut()
    expect(written).toEqual([
      'offline-signed-out=u1; domain=example.test; path=/; max-age=7776000; samesite=lax',
      'offline-signed-out=; domain=example.test; path=/; max-age=0',
    ])
    expect([hasSignedOut('u1'), hasSignedOut('u')]).toEqual([true, false])
    held = 'csrftoken=x'
    expect(hasSignedOut('u1')).toBe(false)
  })
})
