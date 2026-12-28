import { photoUrl, photoUrls } from '@/lib/photoUrl'

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'example.test' } }))
vi.mock('@/config/server', () => ({ serverConfig: () => ({ TLS: { TERMINATION: 'self' } }) }))
const headers = vi.fn(async () => new Headers({ host: 'admin.example.test:8443', 'x-forwarded-proto': 'https' }))
vi.mock('next/headers', () => ({ headers: () => headers() }))

describe('photoUrl', () => {
  it("is on the API's own origin, port and all, from the admin too", async () => {
    expect(await photoUrl('/v0/users/u1/photo/?v=p1')).toBe('https://api.example.test:8443/v0/users/u1/photo/?v=p1')
  })

  it.each([null, undefined])('is nowhere for %s', async (photo) => {
    headers.mockClear()

    expect(await photoUrl(photo)).toBeUndefined()
    expect(headers).not.toHaveBeenCalled()
  })

  it('is asked for a whole list at once, with some having none', async () => {
    const urlOf = await photoUrls()

    expect(urlOf('/p.jpg')).toBe('https://api.example.test:8443/p.jpg')
    expect(urlOf(null)).toBeUndefined()
  })
})
