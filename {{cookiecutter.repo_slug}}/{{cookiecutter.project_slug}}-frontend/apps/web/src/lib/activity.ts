import type { Translate } from '@/i18n/config'
import { formatUserAgent } from '@/lib/formatUserAgent'
import { changedFields, historyFieldLabels } from '@/lib/historyLabels'
import { languageName } from '@/lib/languageName'

import type { ApiQuery, ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type Activity = ApiType<'UserHistory'>
export type ActivityQuery = NonNullable<ApiQuery<'/v0/users/{id}/history/'>>
export type ActivityPart = NonNullable<ActivityQuery['part']>[number]

/** What the log is made of, as its Type filter offers it. Written out: an assembled key is a plain string. */
export function activityParts(t: Translate): Record<ActivityPart, string> {
  return {
    user: t('auth:activityPartUser'),
    email: t('auth:activityPartEmail'),
    second_factor: t('auth:activityPartSecondFactor'),
{%- if cookiecutter.social_login != "excluded" %}
    connection: t('auth:activityPartConnection'),
{%- endif %}
    session: t('auth:activityPartSession'),
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    token: t('auth:activityPartToken'),
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    application: t('auth:activityPartApplication'),
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    support_session: t('auth:activityPartSupportSession'),
{%- endif %}
  }
}

type Changes = Record<string, [unknown, unknown] | undefined>

function emailChanged(changes: Changes, t: Translate): string {
  if (changes.primary?.[1]) return t('auth:activityEmailPrimary')
  if (changes.verified?.[1]) return t('auth:activityEmailConfirmed')
  return t('auth:activityEmailUpdate')
}
{%- if cookiecutter.oauth_provider != "excluded" %}

function applicationChanged(changes: Changes, t: Translate): string {
  const approval = changes.approval?.[1]
  if (approval === 'approved') return t('auth:activityApplicationApproved')
  if (approval === 'withdrawn') return t('auth:activityApplicationWithdrawn')
  return t('auth:activityApplicationUpdate')
}
{%- endif %}

/** What happened, in a few words. */
export function activityTitle({ part, action, changes }: Activity, t: Translate): string {
  const changed = (changes ?? {}) as Changes
  const titles: Record<ActivityPart, Record<string, string>> = {
    user: {
      insert: t('auth:profileHistoryActionInsert'),
      update: t('auth:profileHistoryActionUpdate'),
    },
    email: {
      insert: t('auth:activityEmailInsert'),
      update: emailChanged(changed, t),
      delete: t('auth:activityEmailDelete'),
    },
    second_factor: {
      insert: t('auth:activitySecondFactorInsert'),
      delete: t('auth:activitySecondFactorDelete'),
    },
{%- if cookiecutter.social_login != "excluded" %}
    connection: {
      insert: t('auth:activityConnectionInsert'),
      delete: t('auth:activityConnectionDelete'),
    },
{%- endif %}
    session: {
      insert: t('auth:activitySessionInsert'),
      delete: t('auth:activitySessionDelete'),
    },
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    token: {
      insert: t('auth:activityTokenInsert'),
      update: t('auth:activityTokenUpdate'),
      delete: t('auth:activityTokenDelete'),
    },
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    application: {
      insert: t('auth:activityApplicationInsert'),
      update: applicationChanged(changed, t),
      delete: t('auth:activityApplicationDelete'),
    },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    support_session: {
      insert: t('auth:activitySupportSessionInsert'),
      update: t('auth:activitySupportSessionUpdate'),
    },
{%- endif %}
  }
  // A part a project adds and hasn't worded yet still shows.
  return titles[part as ActivityPart]?.[action] ?? t('auth:notificationSomethingChanged')
}

/** Whether it is one to look twice at: how the account is signed in to, and who else was let in. */
export function isAboutSecurity({ part, changes }: Pick<Activity, 'part' | 'changes'>): boolean {
{%- if cookiecutter.impersonation != "excluded" %}
  if (part === 'support_session') return true
{%- endif %}
  return (
    part === 'second_factor' || (part === 'user' && changes !== null && ('password' in changes || 'email' in changes))
  )
}

/** One value that changed. Neither is known where a value is kept from the log, as a password is. */
export type ActivityChange = { field: string; label: string; old: string; new: string }

/** What each value was and became, for the parts whose values say more than their name. */
export function activityChanges(
  { part, action, changes }: Activity,
  t: Translate,
  moment: (at: string) => string
): ActivityChange[] {
  if (action !== 'update') return []
  // Of the account any field is told; of the rest only its name, the others being told by the title.
  const labels =
    part === 'user' ? historyFieldLabels(t) : ({ name: t('auth:activityFieldName') } as Record<string, string>)
  const fields = changedFields(changes, {}).filter((field) => part === 'user' || field === 'name')
  const said = (field: string, value: unknown) => {
    if (value === null || value === undefined || value === '') return ''
    if (typeof value === 'boolean') return value ? t('auth:personSettingYes') : t('auth:personSettingNo')
    if (field === 'last_login') return moment(String(value))
    return field === 'language' ? languageName(String(value)) : String(value)
  }
  return fields.map((field) => {
    const [before, after] = (changes as Changes)[field] ?? []
    return {
      field,
      label: Object.hasOwn(labels, field) ? labels[field] : field,
      old: said(field, before),
      new: said(field, after),
    }
  })
}

/** Which one it was; nothing where there is nothing more to say. */
export function activityDetail({ part, about }: Pick<Activity, 'part' | 'about'>, t: Translate): string | null {
  if (part === 'session') return formatUserAgent(about ?? '').name ?? t('auth:profileSessionsUnknownDevice')
  if (part === 'second_factor') {
    const factors: Record<string, string> = {
      totp: t('auth:activityFactorTotp'),
      webauthn: t('auth:activityFactorWebauthn'),
      recovery_codes: t('auth:activityFactorRecoveryCodes'),
    }
    return (about && factors[about]) || about
  }
{%- if cookiecutter.social_login != "excluded" %}
  // A provider's id, such as "google": its name is only known while it is still offered.
  if (part === 'connection' && about) return about.charAt(0).toUpperCase() + about.slice(1)
{%- endif %}
  return about
}
