import { languageName } from '@/lib/languageName'

import { describe, expect, it } from 'vitest'

describe('languageName', () => {
  it.each([
    ['en', 'English'],
    ['tr', 'Türkçe'],
    ['de', 'Deutsch'],
  ])('names %s in itself', (code, name) => {
    expect(languageName(code)).toBe(name)
  })

  it('gives back what is no code of one', () => {
    expect(languageName('english_us')).toBe('english_us')
  })
})
