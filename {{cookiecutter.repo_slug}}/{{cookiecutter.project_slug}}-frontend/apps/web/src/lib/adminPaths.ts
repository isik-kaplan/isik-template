/** Every section the admin serves at admin.<domain>'s root, whoever may see it: the proxy routes these to /admin and
 *  the navigation lists them, so the two can't drift apart. */
export const ADMIN_PATHS = [
  '/people',
  '/groups',
  '/labels',
  '/app-approvals',
  '/settings',
  '/scheduled-tasks',
  '/task-runs',
  '/tasks',
  '/email-domains',
{%- if cookiecutter.legal_documents != "excluded" %}
  '/documents',
{%- endif %}
  '/features',
  '/notifications',
  '/announcements',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  '/tokens',
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
  '/invitations',
  '/join-links',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  '/support-sessions',
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
  '/webhooks',
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  '/store-events',
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
  '/attachments',
  '/libraries',
{%- endif %}
] as const

export type AdminPath = (typeof ADMIN_PATHS)[number]

/** Whether a path is the admin's root or inside one of its sections. */
export function isAdminPath(pathname: string): boolean {
  return pathname === '/' || ADMIN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
