import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type NoticeStep = { href: string; label: string }

/** Where somebody goes on from a notification, for the kinds that have such a place. */
export function noticeStep(
  { kind, variant{% if cookiecutter.oauth_provider != "excluded" %}, subject_id{% endif %} }: Pick<ApiType<'InboxItem'>, 'kind' | 'variant'{% if cookiecutter.oauth_provider != "excluded" %} | 'subject_id'{% endif %}>,
  t: Translate
): NoticeStep | null {
  const emails = { href: '/profile/emails', label: t('auth:noticeStepEmails') }
  const password = { href: '/profile/password', label: t('auth:noticeStepPassword') }
  const twoFactor = { href: '/profile/two-factor', label: t('auth:noticeStepTwoFactor') }
  const sessions = { href: '/profile/sessions', label: t('auth:noticeStepSessions') }
  const changes: Record<string, NoticeStep | undefined> = {
    password_changed: password,
    password_set: password,
    email_changed: emails,
    email_deleted: emails,
    totp_activated: twoFactor,
    totp_deactivated: twoFactor,
    recovery_codes_generated: twoFactor,
    webauthn_added: twoFactor,
    webauthn_removed: twoFactor,
{%- if cookiecutter.social_login != "excluded" %}
    account_connected: { href: '/profile/connections', label: t('auth:noticeStepConnections') },
    account_disconnected: { href: '/profile/connections', label: t('auth:noticeStepConnections') },
{%- endif %}
  }
  const steps: Record<string, NoticeStep | undefined> = {
    account_changed: changes[String(variant)],
    second_factor_reset: twoFactor,
    second_factor_reminder: twoFactor,
    signed_out_by_policy: sessions,
    deletion_cancelled: sessions,
    notification_settings_forced: { href: '/profile/notification-settings', label: t('auth:noticeStepSettings') },
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    token_created: { href: '/profile/tokens', label: t('auth:noticeStepTokens') },
    token_revoked: { href: '/profile/tokens', label: t('auth:noticeStepTokens') },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    support_session_started: {
      href: '/profile/activity?part=support_session',
      label: t('auth:noticeStepSupport'),
    },
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    application_reviewed: subject_id
      ? { href: `/applications/${subject_id}`, label: t('auth:noticeStepApplication') }
      : undefined,
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
    data_export: { href: '/profile/details#data-export', label: t('auth:noticeStepDataExport') },
{%- endif %}
  }
  return steps[kind] ?? null
}
