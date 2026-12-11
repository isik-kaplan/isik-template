import { attachmentUrl, richTextUrls } from '@/lib/attachmentUrls'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { defaultUrlTransform } from 'react-markdown'
import { describe, expect } from 'vitest'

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
