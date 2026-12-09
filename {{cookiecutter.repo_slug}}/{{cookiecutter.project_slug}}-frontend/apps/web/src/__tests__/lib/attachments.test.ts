import { fileSize, isImage } from '@/lib/attachments'

import { describe, expect, it } from 'vitest'

describe('fileSize', () => {
  it.each([
    [0, '0B'],
    [512, '512B'],
    // Whole bytes only, should a size ever come in parts.
    [1.5, '2B'],
    [1536, '1.5 kB'],
    [10 * 1024 * 1024, '10 MB'],
    [5 * 1024 ** 3, '5 GB'],
    [7 * 1024 ** 4, '7,168 GB'],
  ])('words %s bytes as %j', (bytes, words) => {
    expect(fileSize(bytes, 'en')).toBe(words)
  })

  it("speaks the reader's language", () => {
    expect(fileSize(1536, 'tr')).toBe('1,5 kB')
  })
})

describe('isImage', () => {
  it('knows a picture by its type', () => {
    expect([isImage('image/png'), isImage('image/webp'), isImage('application/pdf')]).toEqual([true, true, false])
  })
})
