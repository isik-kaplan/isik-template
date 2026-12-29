import { visitorFetch } from '@/lib/visitor'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const key = vi.hoisted(() => ({ value: '' }))
vi.mock('@/config/server', () => ({ serverConfig: () => ({ FRONTEND_KEY: key.value }) }))

describe("a server read on a visitor's behalf", () => {
  test.prop([fc.option(fc.stringMatching(/^[a-z0-9]{8,32}$/), { nil: '' }), fc.option(fc.ipV4(), { nil: null })])(
    'carries the frontend key and the visitor only when both are known',
    async (frontendKey, visitor) => {
      key.value = frontendKey
      const sent = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null))
      const read = visitorFetch(new Headers(visitor ? { 'x-client-ip': visitor } : {}), sent)

      await read('http://api.test-project.test/', { headers: { Accept: 'application/json' } })

      const headers = new Headers(sent.mock.calls[0][1]?.headers)
      const both = Boolean(frontendKey && visitor)
      expect(headers.get('X-Frontend-Key')).toBe(both ? frontendKey : null)
      expect(headers.get('X-Visitor-Ip')).toBe(both ? visitor : null)
      expect(headers.get('Accept')).toBe('application/json')
    }
  )
  test.prop([fc.option(fc.constantFrom('Europe/Berlin', 'America/Port_of_Spain'), { nil: null }), fc.boolean()], {
    // With a zone and without one, whatever the seed draws.
    examples: [
      ['Europe/Berlin', true],
      [null, true],
    ],
  })("names the visitor's time zone as their cookie has it, and none without one", async (zone, among) => {
    const sent = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null))
    const cookie = [among && 'theme=dark', zone && `time_zone=${encodeURIComponent(zone)}`].filter(Boolean).join('; ')

    await visitorFetch(new Headers({ cookie }), sent)('http://api.test-project.test/')

    const told = new Headers(sent.mock.calls[0][1]?.headers).get('X-Time-Zone')
    expect(told).toBe(zone && encodeURIComponent(zone))
  })
})
