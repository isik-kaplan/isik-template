import { phoneRequirement } from '@/config/phone'
import { {% if cookiecutter.oauth_provider != "excluded" %}applicationsAreOn, {% endif %}{% if cookiecutter.webhooks != "excluded" %}maySeeWebhooks, {% endif %}mfaIsOn{% if cookiecutter.personal_access_tokens != "excluded" %}, personalAccessTokensAreOn{% endif %} } from '@/lib/access'
{%- if cookiecutter.social_login != "excluded" %}
import { passwordsSignIn } from '@/lib/passwords'
import { socialLoginIsUsable } from '@/lib/socialProviders'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type ProfileSection = {
  href:
    | '/profile/details'
    | '/profile/emails'
    | '/profile/phone'
    | '/profile/password'
    | '/profile/two-factor'
    | '/profile/sessions'
{%- if cookiecutter.social_login != "excluded" %}
    | '/profile/connections'
{%- endif %}
    | '/profile/notifications'
    | '/profile/activity'
    | '/profile/notification-settings'
    | '/profile/settings'
    | '/profile/tokens'
    | '/profile/applications'
    | '/applications'
    | '/webhooks'
  group: 'activity' | 'account' | 'preferences' | 'developer'
}

/** The parts of the profile `me` has (undefined while the API can't say who they are: then nothing that needs their
 *  rights), in the order its navigation lists them: phone only while accounts have
 *  numbers, password only while one signs in, two-factor only while MFA is on, tokens and applications only while
 *  they are switched on. */
export function profileSections(me: ApiType<'User'> | undefined): ProfileSection[] {
  const sections: (ProfileSection | false)[] = [
    { href: '/profile/notifications', group: 'activity' },
    { href: '/profile/activity', group: 'activity' },
    { href: '/profile/details', group: 'account' },
    { href: '/profile/emails', group: 'account' },
    phoneRequirement() !== 'none' && { href: '/profile/phone', group: 'account' },
{%- if cookiecutter.social_login == "excluded" %}
    { href: '/profile/password', group: 'account' },
{%- else %}
    passwordsSignIn() && { href: '/profile/password', group: 'account' },
{%- endif %}
    mfaIsOn() && { href: '/profile/two-factor', group: 'account' },
    { href: '/profile/sessions', group: 'account' },
{%- if cookiecutter.social_login != "excluded" %}
    socialLoginIsUsable() && { href: '/profile/connections', group: 'account' },
{%- endif %}
    { href: '/profile/notification-settings', group: 'preferences' },
    { href: '/profile/settings', group: 'preferences' },
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    personalAccessTokensAreOn() && { href: '/profile/tokens', group: 'developer' },
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    applicationsAreOn(me) && { href: '/profile/applications', group: 'developer' },
    applicationsAreOn(me) && { href: '/applications', group: 'developer' },
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
    me !== undefined && maySeeWebhooks(me) && { href: '/webhooks', group: 'developer' },
{%- endif %}
  ]
  return sections.filter((section) => section !== false)
}
