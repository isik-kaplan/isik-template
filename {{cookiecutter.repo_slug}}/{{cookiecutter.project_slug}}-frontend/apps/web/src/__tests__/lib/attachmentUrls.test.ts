import { attachmentUrl, richTextUrls } from '@/lib/attachmentUrls'

import { describe, expect, it } from 'vitest'

describe('attachmentUrl', () => {
  it("is where the API serves the attachment's bytes, its id escaped", () => {
    expect(attachmentUrl('https://api.example.test', 'a/b')).toBe('https://api.example.test/v0/attachments/a%2Fb/file/')
  })
})

describe('richTextUrls', () => {
  const urls = richTextUrls('https://api.example.test')

  it('serves an attachment from the API', () => {
    expect(urls('attachment:abc')).toBe('https://api.example.test/v0/attachments/abc/file/')
  })

  it('keeps an ordinary link, and drops one that would run script', () => {
    expect(urls('https://example.test/x')).toBe('https://example.test/x')
    expect(urls('javascript:alert(1)')).toBe('')
  })
})
