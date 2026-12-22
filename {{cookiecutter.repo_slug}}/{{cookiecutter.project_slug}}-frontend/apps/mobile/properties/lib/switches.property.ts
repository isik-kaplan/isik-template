import fc from 'fast-check'

// Each switch as a build has it set on, off, or not at all - then the answer given at generation.
const SETTINGS = fc.constantFrom(undefined, 'true', 'false')

// Runs `read` with `name` set to `value`, on modules loaded afresh, since some switches are read at import.
function withSwitch<T>(name: string, value: string | undefined, read: () => T): T {
  const before = process.env[name]
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
  try {
    let found: T | undefined
    jest.isolateModules(() => {
      found = read()
    })
    return found as T
  } finally {
    process.env[name] = before
  }
}

const on = (value: string | undefined, generated: boolean) => (value === undefined ? generated : value === 'true')

describe('the switches a build sets', () => {
{%- if cookiecutter.legal_documents != "excluded" %}
  it('asks for the legal documents only while they are on', () => {
    fc.assert(
      fc.property(SETTINGS, (value) => {
        const isOn = withSwitch('EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED', value, () =>
          (jest.requireActual('@/lib/legalDocuments') as typeof import('@/lib/legalDocuments')).legalDocumentsAreOn()
        )
        expect(isOn).toBe(on(value, {{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }}))
      })
    )
  })
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
{% if cookiecutter.legal_documents != "excluded" %}
{% endif %}  it('asks for a number as generated only while numbers are on', () => {
    fc.assert(
      fc.property(SETTINGS, (value) => {
        const phone = withSwitch(
          'EXPO_PUBLIC_PHONE_ENABLED',
          value,
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          () => (require('@/lib/phoneOption') as typeof import('@/lib/phoneOption')).PHONE
        )
        expect(phone).toBe(on(value, {{ "true" if cookiecutter.phone_enabled == "on" else "false" }}) ? '{{ cookiecutter.phone }}' : 'none')
      })
    )
  })
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
{% if cookiecutter.legal_documents != "excluded" or cookiecutter.phone != "excluded" %}
{% endif %}  it('offers a native provider only while social login is on and the provider is configured', () => {
    fc.assert(
      fc.property(SETTINGS, fc.constantFrom(undefined, 'google', 'google,apple', 'github'), (value, providers) => {
        const before = process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
        if (providers === undefined) delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
        else process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = providers
        try {
          const [isOn, google, apple] = withSwitch('EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED', value, () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const social = require('@/lib/socialProviders') as typeof import('@/lib/socialProviders')
            return [social.socialLoginIsOn(), social.googleSignInEnabled(), social.appleSignInEnabled()]
          })
          const listed = (providers ?? '').split(',')
          expect(isOn).toBe(on(value, {{ "true" if cookiecutter.social_login == "on" else "false" }}))
          expect([google, apple]).toEqual([isOn && listed.includes('google'), isOn && listed.includes('apple')])
        } finally {
          process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = before
        }
      })
    )
  })
{%- endif %}

  it('offers deleting the account unless the build switches it off', () => {
    fc.assert(
      fc.property(SETTINGS, (value) => {
        const isOn = withSwitch(
          'EXPO_PUBLIC_SELF_DELETION',
          value,
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          () => (require('@/lib/selfDeletion') as typeof import('@/lib/selfDeletion')).selfDeletionIsOn()
        )
        expect(isOn).toBe(on(value, true))
      })
    )
  })
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('offers tokens only while they are on', () => {
    fc.assert(
      fc.property(SETTINGS, (value) => {
        const isOn = withSwitch('EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED', value, () => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const tokens = require('@/lib/personalAccessTokens') as typeof import('@/lib/personalAccessTokens')
          return tokens.personalAccessTokensAreOn()
        })
        expect(isOn).toBe(on(value, {{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }}))
      })
    )
  })
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('lists the apps let in in every provider mode but off', () => {
    fc.assert(
      fc.property(fc.constantFrom(undefined, 'off', 'approval', 'auto'), (mode) => {
        const isOn = withSwitch('EXPO_PUBLIC_OAUTH_PROVIDER_MODE', mode, () => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const apps = require('@/lib/authorizedApplications') as typeof import('@/lib/authorizedApplications')
          return apps.applicationsAreOn()
        })
        expect(isOn).toBe((mode ?? '{{ cookiecutter.oauth_provider }}') !== 'off')
      })
    )
  })
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}

  it('offers membership only while billing is on', () => {
    fc.assert(
      fc.property(SETTINGS, (value) => {
        const isOn = withSwitch(
          'EXPO_PUBLIC_BILLING_ENABLED',
          value,
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          () => (require('@/lib/billing') as typeof import('@/lib/billing')).billingIsOn()
        )
        expect(isOn).toBe(on(value, {{ "true" if cookiecutter.billing == "on" else "false" }}))
      })
    )
  })
{%- endif %}
})
