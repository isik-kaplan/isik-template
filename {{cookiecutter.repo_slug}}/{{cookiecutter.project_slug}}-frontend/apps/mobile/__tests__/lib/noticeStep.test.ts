import i18n from '@/lib/i18n'
import { inboxTopics } from '@/lib/inboxTopics'
import { noticeStep } from '@/lib/noticeStep'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

const step = (kind: string, variant: string | null = null, subject_id: string | null = null) =>
  noticeStep({ kind, variant, subject_id } as ApiType<'InboxItem'>, i18n.t)

it.each([
  ['password_changed', '/profile/password', 'Change your password'],
  ['password_set', '/profile/password', 'Change your password'],
  ['email_changed', '/profile/emails', 'See your email addresses'],
  ['email_deleted', '/profile/emails', 'See your email addresses'],
  ['totp_activated', '/profile/two-factor', 'See two-factor'],
  ['totp_deactivated', '/profile/two-factor', 'See two-factor'],
  ['recovery_codes_generated', '/profile/two-factor', 'See two-factor'],
  ['webauthn_added', '/profile/two-factor', 'See two-factor'],
  ['webauthn_removed', '/profile/two-factor', 'See two-factor'],
{%- if cookiecutter.social_login != "excluded" %}
  ['account_connected', '/profile/connections', 'See your connections'],
  ['account_disconnected', '/profile/connections', 'See your connections'],
{%- endif %}
])('leads on from an account whose %s', (variant, href, label) =>
  expect(step('account_changed', variant)).toEqual({ href, label })
)

it.each([
  ['second_factor_reset', '/profile/two-factor', 'See two-factor'],
  ['second_factor_reminder', '/profile/two-factor', 'See two-factor'],
  ['signed_out_by_policy', '/profile/sessions', 'See your sessions'],
  ['deletion_cancelled', '/profile/sessions', 'See your sessions'],
  ['notification_settings_forced', '/profile/notification-settings', 'See your notification settings'],
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  ['token_created', '/profile/tokens', 'See your tokens'],
  ['token_revoked', '/profile/tokens', 'See your tokens'],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  ['support_session_started', '/profile/history', 'See what support did'],
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
  ['data_export', '/profile/data-export', 'Go to your export'],
{%- endif %}
])('leads on from %s', (kind, href, label) => expect(step(kind)).toEqual({ href, label }))
{%- if cookiecutter.oauth_provider != "excluded" %}

it('leads to the application reviewed, while it is still known', () => {
  expect(step('application_reviewed', null, 'a1')).toEqual({
    href: '/profile/registered/a1',
    label: 'Open the application',
  })
  expect(step('application_reviewed')).toBeNull()
})
{%- endif %}

it.each([
  ['one_off', null],
  ['account_changed', null],
  ['account_changed', 'yours'],
])('leads nowhere from %s, %s', (kind, variant) => expect(step(kind, variant)).toBeNull())

it('has words for each topic', () => {
  const topics = inboxTopics(i18n.t)
  expect(topics.security).toBe('Security')
  expect(topics.announcements).toBe('Announcements')
  expect(topics.other).toBe('Other')
{%- if cookiecutter.oauth_provider != "excluded" %}
  expect(topics.applications).toBe('Applications')
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  expect(topics.billing).toBe('Billing')
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
  expect(topics.downloads).toBe('Downloads')
{%- endif %}
})
