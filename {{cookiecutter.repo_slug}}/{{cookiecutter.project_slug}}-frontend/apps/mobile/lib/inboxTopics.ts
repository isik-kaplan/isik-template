import type { ApiQuery } from '@{{ cookiecutter.repo_slug }}/api'

import type { TFunction } from 'i18next'

export type InboxQuery = NonNullable<ApiQuery<'/v0/notifications/inbox/'>>
export type Topic = NonNullable<InboxQuery['topic']>[number]

/** What a notification may be about, in the order the inbox offers them. Written out: an assembled key is a plain string. */
export function inboxTopics(t: TFunction): Record<Topic, string> {
  return {
    security: t('inboxTopicSecurity'),
{%- if cookiecutter.oauth_provider != "excluded" %}
    applications: t('inboxTopicApplications'),
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    billing: t('inboxTopicBilling'),
{%- endif %}
{%- if cookiecutter.data_export != "excluded" or cookiecutter.people_export != "excluded" %}
    downloads: t('inboxTopicDownloads'),
{%- endif %}
    announcements: t('inboxTopicAnnouncements'),
    other: t('inboxTopicOther'),
  }
}
