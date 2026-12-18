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

  it('leaves the OAuth provider as generated{% if cookiecutter.social_login != "excluded" %} and names no social provider{% endif %} when {% if cookiecutter.social_login != "excluded" %}neither is{% else %}it is not{% endif %} set', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.OAUTH_PROVIDER.MODE).toBe('{{ "off" if cookiecutter.oauth_provider == "excluded" else cookiecutter.oauth_provider }}')
{%- if cookiecutter.social_login != "excluded" %}
    expect(CONFIG.SOCIAL_LOGIN.PROVIDERS).toEqual([])
{%- endif %}

    vi.unstubAllEnvs()
    vi.resetModules()
  })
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

  it('reads the OAuth provider mode from its own variable', async () => {
    vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
    vi.stubEnv('{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__MODE', 'auto')
    vi.resetModules()

    const { CONFIG } = await import('@/config/public')

    expect(CONFIG.OAUTH_PROVIDER.MODE).toBe('auto')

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
