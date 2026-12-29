import { type FilterSpec, wordFor } from '@/components/app/Filters/filterSpec'

import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import type { Audience, PeopleQuery } from './peopleFilters'

type OneOffNotice = ApiType<'OneOffNotice'>

/** Where a notice goes out, in words. Spelled out per channel: i18next-parser only finds a literal key. */
export function channelLabel(channel: OneOffNotice['channels'][number], t: Translate): string {
  return { inbox: t('auth:channelInbox'), email: t('auth:channelEmail'), push: t('auth:channelPush') }[channel]
}

export function announcementStatus(status: OneOffNotice['status'], t: Translate): string {
  return {
    draft: t('auth:announcementDraft'),
    sending: t('auth:announcementSending'),
    sent: t('auth:announcementWasSent'),
  }[status]
}

/** Who a notice was for, a line for each filter, in the filters' own words where they still offer the value. */
export function audienceLines(specs: FilterSpec<PeopleQuery>[], audience: Audience, t: Translate): string[] {
  return specs.flatMap((spec) => {
    const held = audience[spec.name]
    if (held) {
      const values = held.map((value) => wordFor(spec, value))
      const all = spec.kind === 'many' && audience[spec.match!]?.[0] === 'all'
      return [`${spec.label}: ${values.join(all ? t('auth:audienceAnd') : ', ')}`]
    }
    if (spec.kind !== 'many' || !spec.presence) return []
    const presence = audience[spec.presence]?.[0]
    return presence ? [`${spec.label}: ${presence === 'true' ? spec.words.some : spec.words.none}`] : []
  })
}
