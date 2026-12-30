import type { Translate } from '@/i18n/config'

import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

export type InboxQuery = NonNullable<ApiQuery<'/v0/notifications/inbox/'>>
export type Topic = NonNullable<InboxQuery['topic']>[number]

/** What a notification may be about, in the order the inbox offers them. Written out: an assembled key is a plain string. */
export function inboxTopics(t: Translate): Record<Topic, string> {
  return {
    security: t('auth:inboxTopicSecurity'),
{%- if cookiecutter.oauth_provider != "excluded" %}
    applications: t('auth:inboxTopicApplications'),
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    billing: t('auth:inboxTopicBilling'),
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
    downloads: t('auth:inboxTopicDownloads'),
{%- endif %}
    announcements: t('auth:inboxTopicAnnouncements'),
    other: t('auth:inboxTopicOther'),
  }
}
