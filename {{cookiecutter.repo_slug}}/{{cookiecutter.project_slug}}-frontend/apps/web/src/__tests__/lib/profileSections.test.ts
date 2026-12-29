import { profileSections } from '@/lib/profileSections'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({
  WEBHOOKS: { ENABLED: true },
  PERSONAL_ACCESS_TOKENS: { ENABLED: true },
  MFA: { ENABLED: true },
  SOCIAL_LOGIN: { ENABLED: true, PROVIDERS: ['github'] as string[], ICONS: [] as string[], ADMIN_ONLY: [] as string[] },
}))
vi.mock('@/config/public', () => ({ CONFIG }))
const phone = vi.hoisted(() => ({ current: 'none' }))
vi.mock('@/config/phone', () => ({
  phoneRequirement: () => phone.current,
}))
{%- if cookiecutter.social_login != "excluded" %}
const passwords = vi.hoisted(() => ({ signIn: true }))
vi.mock('@/lib/passwords', () => ({ passwordsSignIn: () => passwords.signIn }))
{%- endif %}

const ME = { is_staff: true, is_superuser: false, permissions: [] } as never
const hrefs = () => profileSections(ME).map(({ href }) => href)

describe('profileSections', () => {
  beforeEach(() => {
    CONFIG.WEBHOOKS.ENABLED = true
    CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED = true
    CONFIG.MFA.ENABLED = true
    CONFIG.SOCIAL_LOGIN.ENABLED = true
    CONFIG.SOCIAL_LOGIN.PROVIDERS = ['github']
    phone.current = 'none'
{%- if cookiecutter.social_login != "excluded" %}
    passwords.signIn = true
{%- endif %}
  })

  it("lists what happened, then the account's sections, then its preferences, then what a developer uses", () => {
    expect(profileSections(ME).slice(0, {{ 10 if cookiecutter.social_login != "excluded" else 9 }})).toEqual([
      { href: '/profile/notifications', group: 'activity' },
      { href: '/profile/activity', group: 'activity' },
      { href: '/profile/details', group: 'account' },
      { href: '/profile/emails', group: 'account' },
      { href: '/profile/password', group: 'account' },
      { href: '/profile/two-factor', group: 'account' },
      { href: '/profile/sessions', group: 'account' },
{%- if cookiecutter.social_login != "excluded" %}
      { href: '/profile/connections', group: 'account' },
{%- endif %}
      { href: '/profile/notification-settings', group: 'preferences' },
      { href: '/profile/settings', group: 'preferences' },
    ])
  })

{%- if cookiecutter.social_login == "excluded" %}

  it('has a phone section only while accounts have numbers', () => {
    phone.current = 'optional'

    expect(profileSections(ME)[4]).toEqual({ href: '/profile/phone', group: 'account' })
  })
{%- else %}

  it('has a phone section only while accounts have numbers, and a password one only while one signs in', () => {
    phone.current = 'optional'
    passwords.signIn = false

    expect(profileSections(ME)[4]).toEqual({ href: '/profile/phone', group: 'account' })
    expect(hrefs()).not.toContain('/profile/password')
  })
{%- endif %}

  it('leads to two-factor only while MFA is on', () => {
    expect(hrefs()).toContain('/profile/two-factor')

    CONFIG.MFA.ENABLED = false
    expect(hrefs()).not.toContain('/profile/two-factor')
  })

{%- if cookiecutter.oauth_provider != "excluded" %}

  it('has the applications only while the server lets apps in', () => {
    expect(hrefs()).not.toContain('/profile/applications')
    expect(hrefs()).not.toContain('/applications')

    expect(profileSections({ ...(ME as object), applications_on: true } as never)).toEqual(
      expect.arrayContaining([
        { href: '/profile/applications', group: 'developer' },
        { href: '/applications', group: 'developer' },
      ])
    )
  })
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('leads to the tokens, first of what a developer uses, while they are on, and not while off', () => {
    expect(profileSections(ME)[{{ 10 if cookiecutter.social_login != "excluded" else 9 }}]).toEqual({ href: '/profile/tokens', group: 'developer' })

    CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED = false
    expect(hrefs()).not.toContain('/profile/tokens')
  })
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}

  it('leads to the webhooks while they are on, and nowhere near them while off', () => {
    expect(profileSections(ME)).toContainEqual({ href: '/webhooks', group: 'developer' })

    CONFIG.WEBHOOKS.ENABLED = false
    expect(hrefs()).not.toContain('/webhooks')
  })
{%- endif %}

  it("leaves out what needs the person's rights while the API can't say who they are", () => {
    expect(profileSections(undefined).map(({ href }) => href)).not.toContain('/webhooks')
    expect(profileSections(undefined)).toContainEqual({ href: '/profile/details', group: 'account' })
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('leads to the linked accounts only while social login is on and some provider is configured', () => {
    expect(hrefs()).toContain('/profile/connections')

    CONFIG.SOCIAL_LOGIN.PROVIDERS = []
    expect(hrefs()).not.toContain('/profile/connections')

    CONFIG.SOCIAL_LOGIN.PROVIDERS = ['github']
    CONFIG.SOCIAL_LOGIN.ENABLED = false
    expect(hrefs()).not.toContain('/profile/connections')
  })
{%- endif %}
})
