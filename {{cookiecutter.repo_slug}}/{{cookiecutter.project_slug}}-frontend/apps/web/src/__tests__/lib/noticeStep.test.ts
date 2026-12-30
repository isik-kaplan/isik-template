import { noticeStep } from '@/lib/noticeStep'

import { echoKeys } from '../support/translate'
import { describe, expect, it } from 'vitest'

const step = (kind: string, rest: object = {}) =>
  noticeStep({ kind, variant: null, subject_id: null, ...rest } as never, echoKeys)

describe('noticeStep', () => {
  it.each([
    ['password_changed', '/profile/password', 'noticeStepPassword'],
    ['password_set', '/profile/password', 'noticeStepPassword'],
    ['email_changed', '/profile/emails', 'noticeStepEmails'],
    ['email_deleted', '/profile/emails', 'noticeStepEmails'],
    ['totp_activated', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['totp_deactivated', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['recovery_codes_generated', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['webauthn_added', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['webauthn_removed', '/profile/two-factor', 'noticeStepTwoFactor'],
{%- if cookiecutter.social_login != "excluded" %}
    ['account_connected', '/profile/connections', 'noticeStepConnections'],
    ['account_disconnected', '/profile/connections', 'noticeStepConnections'],
{%- endif %}
  ])('leads from an account changed by %s to %s', (variant, href, label) => {
    expect(step('account_changed', { variant })).toEqual({ href, label: `auth:${label}` })
  })

  it.each([
    ['second_factor_reset', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['second_factor_reminder', '/profile/two-factor', 'noticeStepTwoFactor'],
    ['signed_out_by_policy', '/profile/sessions', 'noticeStepSessions'],
    ['deletion_cancelled', '/profile/sessions', 'noticeStepSessions'],
    ['notification_settings_forced', '/profile/notification-settings', 'noticeStepSettings'],
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['token_created', '/profile/tokens', 'noticeStepTokens'],
    ['token_revoked', '/profile/tokens', 'noticeStepTokens'],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    ['support_session_started', '/profile/activity?part=support_session', 'noticeStepSupport'],
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
    ['data_export', '/profile/details#data-export', 'noticeStepDataExport'],
{%- endif %}
  ])('leads from %s to %s', (kind, href, label) => {
    expect(step(kind)).toEqual({ href, label: `auth:${label}` })
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('leads to the application reviewed, while it is still there', () => {
    expect(step('application_reviewed', { subject_id: 'a1' })).toEqual({
      href: '/applications/a1',
      label: 'auth:noticeStepApplication',
    })
    expect(step('application_reviewed')).toBeNull()
  })
{%- endif %}

  it.each([
    ['one_off', null],
    ['account_changed', null],
    ['account_changed', 'yours'],
  ])('leads nowhere from %s %s', (kind, variant) => {
    expect(step(kind, { variant })).toBeNull()
  })
})
