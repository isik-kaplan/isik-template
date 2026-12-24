import { leavingHref, mayStayUnagreed } from '@/lib/agreements'

import { describe, expect, it } from 'vitest'

describe('mayStayUnagreed', () => {
  it.each([
    ['/', '', false],
    ['/profile/details', '', false],
    ['/profile/details', 'unagreed=1', true],
    // Back from proving who they are, with what they asked for.
    ['/profile/details', 'unagreed=1&resume=abc', true],
    ['/profile/emails', 'unagreed=1', false],
    ['/profile/two-factor', '', false],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['/device', '', false],
    ['/auth/oauth/authorize', '', false],
    ['/auth/oauth/error', '', true],
{%- endif %}
    ['/auth/prove', 'next=%2Fprofile', true],
    ['/auth/age', '', true],
    ['/authors', '', false],
    ['/docs/legal/terms-of-service/v3', '', true],
    ['/whats-new', '', true],
    ['/too-many-requests', '', true],
  ])('%s?%s: %s', (pathname, search, stays) => {
    expect(mayStayUnagreed(pathname, new URLSearchParams(search))).toBe(stays)
  })
})

describe('leavingHref', () => {
  it('leads to a part of a page that opens unagreed', () => {
    const href = leavingHref('delete-account')

    expect(href).toBe('/profile/details?unagreed=1#delete-account')
    const { pathname, searchParams } = new URL(href, 'http://example.test')
    expect(mayStayUnagreed(pathname, searchParams)).toBe(true)
  })
})
