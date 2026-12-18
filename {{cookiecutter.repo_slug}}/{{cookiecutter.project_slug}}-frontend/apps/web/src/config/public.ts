import { boolean, caster, {% if cookiecutter.social_login != "excluded" %}commaSeparatedList, {% endif %}publicConfig, string } from '@isikk/core/next/config'

export const NAME_REQUIREMENTS = [
  'username_with_optional_full',
  'full_only',
  'full_and_username',
  'full_with_optional_username',
  'username_only',
] as const

export type NameRequirement = (typeof NAME_REQUIREMENTS)[number]

// Throws on anything else, so a mistyped value fails the request that reads it, not a later form.
const nameRequirement = caster((value: string): NameRequirement => {
  if (!(NAME_REQUIREMENTS as readonly string[]).includes(value)) {
    throw new Error(
      `ACCOUNTS__NAME_REQUIREMENT is ${JSON.stringify(value)}; it is one of ${NAME_REQUIREMENTS.join(', ')}`
    )
  }
  return value as NameRequirement
})

// Resolved per-request, not baked at build time - one image serves every environment.
export const { CONFIG, PublicConfigScript } = publicConfig(
  {
    DOMAIN: string(),
    ACCOUNTS: {
      NAME_REQUIREMENT: nameRequirement({ missingDefault: '{{ cookiecutter.name_requirement }}' }),
{%- if cookiecutter.phone != "excluded" %}
      // The backend's ACCOUNTS__PHONE__ENABLED: off, nobody is asked for or shown a number.
      PHONE: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.phone_enabled == "on" else "false" }} }) },
{%- endif %}
    },
{%- if cookiecutter.legal_documents != "excluded" %}
    // The backend's LEGAL_DOCUMENTS__ENABLED: off, as if none were chosen. Off too where none were.
    LEGAL_DOCUMENTS: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }} }) },
{%- endif %}
    // The backend's MFA__ENABLED: off, nobody is asked for a second factor or shown a way to set one up.
    MFA: { ENABLED: boolean({ missingDefault: true }) },
    // The backend's OAUTH_PROVIDER__MODE: off, approval or auto.
    OAUTH_PROVIDER: { MODE: string({ missingDefault: '{{ "off" if cookiecutter.oauth_provider == "excluded" else cookiecutter.oauth_provider }}' }) },
{%- if cookiecutter.__attachments != "excluded" %}
    // The backend's ATTACHMENTS__ENABLED: off, the admin's Attachments and Libraries and every way to them are gone.
    ATTACHMENTS: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.__attachments == "on" else "false" }} }) },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    // The backend's IMPERSONATION__ENABLED: off, the admin offers nobody to sign in as.
    IMPERSONATION: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.impersonation == "on" else "false" }} }) },
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    // The backend's INVITATIONS__ENABLED: off, the admin's invitations and join links are gone.
    INVITATIONS: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.invitations == "on" else "false" }} }) },
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    // The backend's PERSONAL_ACCESS_TOKENS__ENABLED: off, the profile's Tokens and every way to it are gone.
    PERSONAL_ACCESS_TOKENS: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }} }) },
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
    // The backend's WEBHOOKS__ENABLED: off, /webhooks and every way to it are gone.
    WEBHOOKS: { ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.webhooks_enabled == "on" else "false" }} }) },
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    SOCIAL_LOGIN: {
      // The backend's SOCIAL_LOGIN__ENABLED: off, no provider is offered, as if PROVIDERS were empty.
      ENABLED: boolean({ missingDefault: {{ "true" if cookiecutter.social_login == "on" else "false" }} }),
      PROVIDERS: commaSeparatedList({ missingDefault: [] }),
      ICONS: commaSeparatedList({ missingDefault: [] }),
      // Of PROVIDERS, those whose button shows only on the admin's sign-in page. The backend never reads it.
      ADMIN_ONLY: commaSeparatedList({ missingDefault: [] }),
      // Nobody signs in here with a password; a superuser still does, in the admin.
      ONLY: boolean({ missingDefault: {{ cookiecutter.social_login_only|lower }} }),
    },
{%- endif %}
  },
  { prefix: '{{ cookiecutter.config_prefix }}', globalKey: '__{{ cookiecutter.config_prefix }}_CONFIG__' }
)
