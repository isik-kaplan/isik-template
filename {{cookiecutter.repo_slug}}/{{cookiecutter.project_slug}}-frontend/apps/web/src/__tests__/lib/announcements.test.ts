import { type FilterSpec, filtersFor } from '@/components/app/Filters/filterSpec'

import type { Translate } from '@/i18n/config'
import { announcementStatus, audienceLines, channelLabel } from '@/lib/announcements'
import type { PeopleQuery } from '@/lib/peopleFilters'

import { expect, it } from 'vitest'

const t = ((key: string) => (key === 'auth:audienceAnd' ? ' and ' : key)) as unknown as Translate
const options = [
  { value: 'a', label: 'Ay' },
  { value: 'b', label: 'Bee' },
]
const filters = filtersFor<PeopleQuery>()
const SPECS: FilterSpec<PeopleQuery>[] = [
  filters.search({ name: 'search', label: 'Search', placeholder: '' }),
  filters.many({
    name: 'labels',
    match: 'labels_match',
    presence: 'labelled',
    label: 'Labels',
    anyLabel: '',
    words: { none: 'None', some: 'Some', these: 'These' },
    options,
  }),
]

it('names each channel and each status', () => {
  expect((['inbox', 'email', 'push'] as const).map((channel) => channelLabel(channel, t))).toEqual([
    'auth:channelInbox',
    'auth:channelEmail',
    'auth:channelPush',
  ])
  expect((['draft', 'sending', 'sent'] as const).map((status) => announcementStatus(status, t))).toEqual([
    'auth:announcementDraft',
    'auth:announcementSending',
    'auth:announcementWasSent',
  ])
})

it.each([
  [{}, []],
  [{ search: ['ada'] }, ['Search: ada']],
  [{ labels: ['a', 'gone'] }, ['Labels: Ay, gone']],
  [{ labels: ['a', 'b'], labels_match: ['all'] }, ['Labels: Ay and Bee']],
  [{ labels: ['a', 'b'], labels_match: ['any'] }, ['Labels: Ay, Bee']],
  [{ labelled: ['true'] }, ['Labels: Some']],
  [{ labelled: ['false'] }, ['Labels: None']],
])('says who %j is for', (audience, lines) => {
  expect(audienceLines(SPECS, audience, t)).toEqual(lines)
})
