import { type Activity, activityDetail, activityParts, activityTitle } from '@/lib/activity'

import type { TFunction } from 'i18next'

const echoKeys = ((key: string) => key) as unknown as TFunction
const event = (part: string, action: string, rest: Partial<Activity> = {}) =>
  ({ part, action, about: null, changes: null, ...rest }) as Activity
const titled = (...of: Parameters<typeof event>) => activityTitle(event(...of), echoKeys)
const detailed = (...of: Parameters<typeof event>) => activityDetail(event(...of), echoKeys)

describe('activityTitle', () => {
  it.each([
    ['user', 'insert', 'profileHistoryActionInsert'],
    ['user', 'update', 'profileHistoryActionUpdate'],
    ['email', 'insert', 'activityEmailInsert'],
    ['email', 'delete', 'activityEmailDelete'],
    ['second_factor', 'insert', 'activitySecondFactorInsert'],
    ['second_factor', 'delete', 'activitySecondFactorDelete'],
{%- if cookiecutter.social_login != "excluded" %}
    ['connection', 'insert', 'activityConnectionInsert'],
    ['connection', 'delete', 'activityConnectionDelete'],
{%- endif %}
    ['session', 'insert', 'activitySessionInsert'],
    ['session', 'delete', 'activitySessionDelete'],
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['token', 'insert', 'activityTokenInsert'],
    ['token', 'update', 'activityTokenUpdate'],
    ['token', 'delete', 'activityTokenDelete'],
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['application', 'insert', 'activityApplicationInsert'],
    ['application', 'delete', 'activityApplicationDelete'],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    ['support_session', 'insert', 'activitySupportSessionInsert'],
    ['support_session', 'update', 'activitySupportSessionUpdate'],
{%- endif %}
  ])('says what %s %s was', (part, action, key) => {
    expect(titled(part, action)).toBe(`${key}`)
  })

  it.each([
    [{ primary: [false, true], verified: [false, true] }, 'activityEmailPrimary'],
    [{ verified: [false, true] }, 'activityEmailConfirmed'],
    [{ primary: [true, false] }, 'activityEmailUpdate'],
    [{ verified: [true, false] }, 'activityEmailUpdate'],
    [null, 'activityEmailUpdate'],
  ])('tells an address changed by %j from another', (changes, key) => {
    expect(titled('email', 'update', { changes })).toBe(`${key}`)
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it.each([
    [{ approval: ['pending', 'approved'] }, 'activityApplicationApproved'],
    [{ approval: ['approved', 'withdrawn'] }, 'activityApplicationWithdrawn'],
    [{ approval: ['approved', 'disabled'] }, 'activityApplicationUpdate'],
    [{ name: ['a', 'b'] }, 'activityApplicationUpdate'],
  ])('tells an application changed by %j from another', (changes, key) => {
    expect(titled('application', 'update', { changes })).toBe(`${key}`)
  })
{%- endif %}

  it.each([
    ['yours', 'insert'],
    ['session', 'update'],
  ])('says something changed for %s %s, which has no words', (part, action) => {
    expect(titled(part, action)).toBe('activitySomethingChanged')
  })
})

describe('activityDetail', () => {
  it('names what changed about the account, and nothing else about it', () => {
    const changes = { first_name: ['', 'Ada'], language: ['', 'en'], updated_at: [1, 2] }
    expect(detailed('user', 'update', { changes })).toBe('profileDetailsFirstNameLabel, profileDetailsLanguageLabel')
    expect(detailed('user', 'update', { changes: { updated_at: [1, 2] } })).toBeNull()
    expect(detailed('user', 'insert', { changes })).toBeNull()
  })

  it('names a browser, or says it does not know it', () => {
    expect(detailed('session', 'insert', { about: 'Mozilla/5.0 (Macintosh; Mac OS X) Firefox/130.0' })).toBe(
      'Firefox on macOS'
    )
    expect(detailed('session', 'insert')).toBe('profileSessionsUnknownDevice')
  })

  it.each([
    ['totp', 'activityFactorTotp'],
    ['webauthn', 'activityFactorWebauthn'],
    ['recovery_codes', 'activityFactorRecoveryCodes'],
    ['yours', 'yours'],
    [null, null],
  ])('names the second factor %s', (about, words) => {
    expect(detailed('second_factor', 'insert', { about })).toBe(words)
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('writes a provider as a name', () => {
    expect(detailed('connection', 'insert', { about: 'google' })).toBe('Google')
    expect(detailed('connection', 'insert')).toBeNull()
  })
{%- endif %}

  it('keeps anything else as it is called', () => {
    expect(detailed('email', 'insert', { about: 'ada@example.test' })).toBe('ada@example.test')
  })
})

describe('activityParts', () => {
  it('words each part differently', () => {
    const words = Object.values(activityParts(echoKeys))
    expect(new Set(words).size).toBe(words.length)
    expect(activityParts(echoKeys)).toMatchObject({
      user: 'activityPartUser',
      email: 'activityPartEmail',
      second_factor: 'activityPartSecondFactor',
{%- if cookiecutter.social_login != "excluded" %}
      connection: 'activityPartConnection',
{%- endif %}
      session: 'activityPartSession',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
      token: 'activityPartToken',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
      application: 'activityPartApplication',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
      support_session: 'activityPartSupportSession',
{%- endif %}
    })
  })
})
