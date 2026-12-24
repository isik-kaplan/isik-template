import { describe, expect, it, vi } from 'vitest'

// PublicConfigScript, unused here, awaits next/server's connection().
vi.mock('next/server', () => ({ connection: vi.fn() }))

describe('CONFIG (public)', () => {
  it('reads DOMAIN from its own env var', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()

    const { CONFIG, PublicConfigScript } = await import('@/config/public')

    expect(CONFIG.DOMAIN).toBe('example.test')
    expect(typeof PublicConfigScript).toBe('function')

    vi.unstubAllEnvs()
    vi.resetModules()
  })

{%- if cookiecutter.social_login != "excluded" %}

  it('names no social provider when none is set', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.SOCIAL_LOGIN.PROVIDERS).toEqual([])

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}

  it.each([
    ['true', true],
    ['false', false],
    [undefined, {{ cookiecutter.social_login_only|lower }}],
  ])('reads SOCIAL_LOGIN__ONLY=%s, defaulting to the answer given at generation', async (value, only) => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY', value)
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.SOCIAL_LOGIN.ONLY).toBe(only)

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}

  it('counts nothing until told what for, with the tool picked at generation', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.ANALYTICS).toEqual({ TOOL: '{{ cookiecutter.analytics|default("none") }}', SITE: '', HOST: '' })

    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([
    ['none', ''],
    ['plausible', 'http://stats.example.test'],
    ['umami', 'https://stats.example.test/umami'],
    ['google', ''],
  ])('reads the analytics tool %s, its site and its host', async (tool, host) => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__ANALYTICS__TOOL', tool)
    vi.stubEnv('{{ cookiecutter.config_prefix }}__ANALYTICS__SITE', 'site-1')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__ANALYTICS__HOST', host)
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.ANALYTICS).toEqual({ TOOL: tool, SITE: 'site-1', HOST: host })

    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([
    ['TOOL', 'matomo', 'ANALYTICS__TOOL is "matomo"; it is one of none, plausible, umami, google'],
    [
      'HOST',
      'stats.example.test',
      'ANALYTICS__HOST is "stats.example.test"; it is an address such as https://stats.example.com',
    ],
    ['HOST', 'https://', 'ANALYTICS__HOST is "https://"; it is an address such as https://stats.example.com'],
    [
      'HOST',
      'see https://stats.example.test',
      'ANALYTICS__HOST is "see https://stats.example.test"; it is an address such as https://stats.example.com',
    ],
  ])('refuses an analytics %s that is not one: %s', async (name, value, message) => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv(`{{ cookiecutter.config_prefix }}__ANALYTICS__${name}`, value)
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(() => CONFIG.ANALYTICS).toThrow(message)

    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([
    ['full_only', 'full_only'],
    [undefined, '{{ cookiecutter.name_requirement }}'],
  ])(
    'reads ACCOUNTS__NAME_REQUIREMENT=%s, defaulting to the answer given at generation',
    async (value, requirement) => {
      vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
      vi.stubEnv('{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT', value)
      vi.resetModules()

      const { CONFIG } = await import('@/config/public')

      expect(CONFIG.ACCOUNTS.NAME_REQUIREMENT).toBe(requirement)

      vi.unstubAllEnvs()
      vi.resetModules()
    }
  )

  it('refuses a name requirement that is not one, naming the five', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT', 'nickname')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(() => CONFIG.ACCOUNTS.NAME_REQUIREMENT).toThrow(
      'ACCOUNTS__NAME_REQUIREMENT is "nickname"; it is one of username_with_optional_full, full_only, ' +
        'full_and_username, full_with_optional_username, username_only'
    )

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- if cookiecutter.billing != "excluded" %}

  it('starts billing {{ "on" if cookiecutter.billing == "on" else "off" }}, as the project was made, and reads it switched from its own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.BILLING.ENABLED).toBe({{ "true" if cookiecutter.billing == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__BILLING__ENABLED', '{{ "false" if cookiecutter.billing == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.BILLING.ENABLED).toBe({{ "false" if cookiecutter.billing == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('starts personal access tokens {{ "on" if cookiecutter.personal_access_tokens == "on" else "off" }}, as the project was made, and reads them switched from their own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED).toBe({{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED', '{{ "false" if cookiecutter.personal_access_tokens == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED).toBe({{ "false" if cookiecutter.personal_access_tokens == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}

  it('starts webhooks {{ "on" if cookiecutter.webhooks_enabled == "on" else "off" }}, as the project was made, and reads them switched from their own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.WEBHOOKS.ENABLED).toBe({{ "true" if cookiecutter.webhooks_enabled == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED', '{{ "false" if cookiecutter.webhooks_enabled == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.WEBHOOKS.ENABLED).toBe({{ "false" if cookiecutter.webhooks_enabled == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}{%- if cookiecutter.legal_documents != "excluded" %}
{%- set legal_on = cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" %}

  it('starts legal documents {{ "on" if legal_on else "off" }}, as the project was made, and reads them switched from their own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.LEGAL_DOCUMENTS.ENABLED).toBe({{ "true" if legal_on else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED', '{{ "false" if legal_on else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.LEGAL_DOCUMENTS.ENABLED).toBe({{ "false" if legal_on else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}

  it('starts attachments {{ cookiecutter.__attachments }}, as the project was made, and reads them switched from their own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.ATTACHMENTS.ENABLED).toBe({{ "true" if cookiecutter.__attachments == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__ATTACHMENTS__ENABLED', '{{ "false" if cookiecutter.__attachments == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.ATTACHMENTS.ENABLED).toBe({{ "false" if cookiecutter.__attachments == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}

  it('starts invitations {{ "on" if cookiecutter.invitations == "on" else "off" }}, as the project was made, and reads them switched from their own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.INVITATIONS.ENABLED).toBe({{ "true" if cookiecutter.invitations == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__INVITATIONS__ENABLED', '{{ "false" if cookiecutter.invitations == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.INVITATIONS.ENABLED).toBe({{ "false" if cookiecutter.invitations == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}

  it('starts impersonation {{ "on" if cookiecutter.impersonation == "on" else "off" }}, as the project was made, and reads it switched from its own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.IMPERSONATION.ENABLED).toBe({{ "true" if cookiecutter.impersonation == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__IMPERSONATION__ENABLED', '{{ "false" if cookiecutter.impersonation == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.IMPERSONATION.ENABLED).toBe({{ "false" if cookiecutter.impersonation == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}

  it('starts social login {{ "on" if cookiecutter.social_login == "on" else "off" }}, as the project was made, and reads it switched from its own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.SOCIAL_LOGIN.ENABLED).toBe({{ "true" if cookiecutter.social_login == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED', '{{ "false" if cookiecutter.social_login == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.SOCIAL_LOGIN.ENABLED).toBe({{ "false" if cookiecutter.social_login == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}

{%- if cookiecutter.phone != "excluded" %}
  it('reads ACCOUNTS__PHONE__ENABLED, defaulting to the answer given at generation', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.ACCOUNTS.PHONE.ENABLED).toBe({{ "true" if cookiecutter.phone_enabled == "on" else "false" }})

    vi.stubEnv('{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED', '{{ "false" if cookiecutter.phone_enabled == "on" else "true" }}')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.ACCOUNTS.PHONE.ENABLED).toBe({{ "false" if cookiecutter.phone_enabled == "on" else "true" }})

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}

  it('starts MFA on and reads it switched off from its own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.MFA.ENABLED).toBe(true)

    vi.stubEnv('{{ cookiecutter.config_prefix }}__MFA__ENABLED', 'false')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.MFA.ENABLED).toBe(false)

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- if cookiecutter.social_login != "excluded" %}

  it('reads the social login providers, icons and admin-only ones as lists, empty when unset', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS', 'github,openid_connect:corp')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.SOCIAL_LOGIN.PROVIDERS).toEqual(['github', 'openid_connect:corp'])
    expect(CONFIG.SOCIAL_LOGIN.ICONS).toEqual([])
    expect(CONFIG.SOCIAL_LOGIN.ADMIN_ONLY).toEqual([])

    vi.stubEnv('{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ADMIN_ONLY', 'openid_connect:corp')
    vi.resetModules()
    expect((await import('@/config/public')).CONFIG.SOCIAL_LOGIN.ADMIN_ONLY).toEqual(['openid_connect:corp'])

    vi.unstubAllEnvs()
    vi.resetModules()
  })
{%- endif %}
})
