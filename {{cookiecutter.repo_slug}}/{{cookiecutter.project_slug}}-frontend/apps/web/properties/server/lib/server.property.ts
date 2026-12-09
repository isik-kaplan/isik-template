import { attachmentUrl, richTextUrls } from '@/lib/attachmentUrls'
import { visitorFetch } from '@/lib/visitor'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { defaultUrlTransform } from 'react-markdown'
import { describe, expect, vi } from 'vitest'

const key = vi.hoisted(() => ({ value: '' }))
vi.mock('@/config/server', () => ({ serverConfig: () => ({ FRONTEND_KEY: key.value }) }))

describe("a rich text document's links", () => {
  const origin = fc.constantFrom('https://api.example.test', 'http://api.localhost:8000')

  test.prop([origin, fc.string()])(
    'show an attachment from the API, its id never leaving the path segment',
    (api, id) => {
      const url = richTextUrls(api)(`attachment:${id}`)

      expect(url).toBe(attachmentUrl(api, id))
      expect(url.startsWith(`${api}/v0/attachments/`)).toBe(true)
      expect(url.slice(`${api}/v0/attachments/`.length, -'/file/'.length)).not.toMatch(/[/?#]/)
      expect(url.endsWith('/file/')).toBe(true)
    }
  )

  test.prop([origin, fc.webUrl()])('leave any other link as Markdown would', (api, link) => {
    expect(richTextUrls(api)(link)).toBe(defaultUrlTransform(link))
  })
})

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
})
