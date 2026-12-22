import i18n from '@/lib/i18n'
import { describedScopes, scopeLabel } from '@/lib/scopes'

describe('scopes', () => {
  it('says the sign-in scopes in words, a permission as the backend describes it, and anything else as it is', () => {
    const described = describedScopes([{ name: 'users:read', label: 'Read people' }])

    expect(scopeLabel('openid', i18n.t, {})).toBe('Know who you are')
    expect(scopeLabel('profile', i18n.t, {})).toBe('See your name and username')
    expect(scopeLabel('email', i18n.t, {})).toBe('See your email address')
    expect(scopeLabel('users:read', i18n.t, described)).toBe('Read people')
    expect(scopeLabel('constructor', i18n.t, described)).toBe('constructor')
    expect(scopeLabel('other', i18n.t, {})).toBe('other')
  })

  it('describes nothing when the scopes cannot be read', () => {
    expect(describedScopes(undefined)).toStrictEqual({})
  })
})
