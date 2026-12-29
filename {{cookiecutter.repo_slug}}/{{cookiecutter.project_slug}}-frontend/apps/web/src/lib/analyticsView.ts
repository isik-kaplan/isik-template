// Every page of the app, as analytics may name it. A list, not a rule that spots secrets: a path missing here is sent
// as OTHER_PAGE, so a new page with a key in its address leaks nothing before somebody thinks of it. The age question
// and its refusal are missing on purpose: they say who is a child.
export const COUNTED_PAGES: readonly string[] = [
  '/',
{%- if cookiecutter.oauth_provider != "excluded" %}
  '/applications',
  '/applications/new',
  '/applications/:id',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
  '/auth/callback-complete',
  '/auth/complete-signup',
{%- endif %}
  '/auth/deletion-scheduled',
  '/auth/forgot-password',
{%- if cookiecutter.invitations != "excluded" %}
  '/auth/invitation/:token',
{%- endif %}
  '/auth/login',
{%- if cookiecutter.oauth_provider != "excluded" %}
  '/auth/oauth/authorize',
  '/auth/oauth/error',
{%- endif %}
  '/auth/password-reset-email-sent',
  '/auth/password-reset/:key',
  '/auth/prove',
{%- if cookiecutter.social_login != "excluded" %}
  '/auth/provider-error',
{%- endif %}
  '/auth/signup',
  '/auth/signup-email-sent',
  '/auth/two-factor',
  '/auth/verify-email-declined',
  '/auth/verify-email-required',
  '/auth/verify-email/:key',
{%- if cookiecutter.phone != "excluded" %}
  '/auth/verify-phone',
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  '/device',
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  '/docs/legal',
  '/docs/legal/:doc',
  '/docs/legal/:doc/:version',
{%- endif %}
  '/docs/storage',
{%- if cookiecutter.offline != "excluded" %}
  '/offline',
{%- endif %}
  '/profile',
  '/profile/activity',
{%- if cookiecutter.oauth_provider != "excluded" %}
  '/profile/applications',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
  '/profile/connections',
{%- endif %}
  '/profile/details',
  '/profile/emails',
  '/profile/notification-settings',
  '/profile/notifications',
  '/profile/password',
{%- if cookiecutter.phone != "excluded" %}
  '/profile/phone',
{%- endif %}
  '/profile/sessions',
  '/profile/settings',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  '/profile/tokens',
{%- endif %}
  '/profile/two-factor',
  '/too-many-requests',
{%- if cookiecutter.webhooks != "excluded" %}
  '/webhooks',
{%- endif %}
  '/whats-new',
]

export const OTHER_PAGE = '/other'

/** The page a path is, with whatever fills its variable parts left out: /auth/invitation/:token, never the token. */
export function countedPage(pathname: string): string {
  const parts = pathname.split('/')
  const same = (page: string) => {
    const names = page.split('/')
    return names.length === parts.length && names.every((name, at) => name.startsWith(':') || name === parts[at])
  }
  return COUNTED_PAGES.find(same) ?? OTHER_PAGE
}

export type View = { origin: string; page: string; referrer: string }

/** The whole of what any tool is told about a page view. The site that linked here is named by its origin alone: its
 *  own address, or a page of ours the browser came from, may carry a key too. */
export function viewOf(pathname: string): View {
  const referrer = /^https?:\/\/[^/?#]+/.exec(document.referrer)
  return { origin: window.location.origin, page: countedPage(pathname), referrer: referrer ? `${referrer[0]}/` : '' }
}
