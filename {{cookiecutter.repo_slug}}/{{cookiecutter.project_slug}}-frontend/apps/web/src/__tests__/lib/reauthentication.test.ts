import { PROVE_PATH, provePath, safeNext, withoutResuming } from '@/lib/reauthentication'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

describe('safeNext', () => {
  it.each([
    ['/profile/emails?tab=1', '/profile/emails?tab=1'],
    ['/', '/'],
    [undefined, '/'],
    ['', '/'],
    ['https://elsewhere.example/steal', '/'],
    ['//elsewhere.example/steal', '/'],
    ['/\\elsewhere.example/steal', '/'],
    ['/\t/elsewhere.example/steal', '/'],
    ['/\n/elsewhere.example/steal', '/'],
    ['profile', '/'],
  ])('keeps %j only when it is a path on this site', (next, expected) => {
    expect(safeNext(next)).toBe(expected)
  })

  test.prop([fc.string()])('never answers with anything a browser would read as another site', (next) => {
    const safe = safeNext(next)

    expect(safe.startsWith('/')).toBe(true)
    expect(new URL(safe, 'http://site.invalid').origin).toBe('http://site.invalid')
  })
})

describe('provePath', () => {
  it('sends somebody to the prove page with where to come back to', () => {
    expect(provePath('/profile/emails?tab=1')).toBe(`${PROVE_PATH}?next=%2Fprofile%2Femails%3Ftab%3D1`)
  })

  it('never carries a way off the site', () => {
    expect(provePath('https://elsewhere.example')).toBe(`${PROVE_PATH}?next=%2F`)
  })
})

describe('withoutResuming', () => {
  it.each([
    ['/profile/phone?resume=t', '/profile/phone'],
    ['/admin/people?page=2&resume=t&q=ada#row', '/admin/people?page=2&q=ada#row'],
    ['/profile/phone?tab=1', '/profile/phone?tab=1'],
    ['/', '/'],
  ])('leaves %s as the page alone, running nothing again', (next, page) => {
    expect(withoutResuming(next)).toBe(page)
  })
})
