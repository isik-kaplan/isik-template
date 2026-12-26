import { filtersFor } from '@/components/app/Filters/filterSpec'

import { mayForceOneOffNotices, maySeeOneOffNotices, maySendOneOffNotices } from '@/lib/access'
import { type PeopleQuery, audienceKey, audienceQuery, shows } from '@/lib/peopleFilters'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect } from 'vitest'

const slug = fc.stringMatching(/^[a-z]{1,8}$/)

describe('who a one-off notice is for', () => {
  test.prop(
    [fc.uniqueArray(slug, { minLength: 1, maxLength: 5 }), fc.uniqueArray(slug, { minLength: 1, maxLength: 5 })],
    {
      examples: [
        [['new', 'old'], ['old']],
        [['new'], ['new', 'old']],
      ],
    }
  )('shows whole only while every label it names is there, in whatever order', (offered, named) => {
    const specs = [
      filtersFor<PeopleQuery>().many({
        name: 'labels',
        match: 'labels_match',
        label: 'Labels',
        anyLabel: 'Everyone',
        words: { these: 'These' },
        options: offered.map((value) => ({ value, label: value })),
      }),
    ]
    const audience = { labels: named }
    expect(shows(specs, audience)).toBe(named.every((label) => offered.includes(label)))
    expect(audienceKey({ labels: [...named].reverse() })).toBe(audienceKey(audience))
    expect(audienceQuery(audience).getAll('labels')).toEqual(named)
  })
})

test.prop([fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean()], {
  examples: [
    [false, false, false, true],
    [false, true, false, false],
  ],
})('writing a one-off notice, and forcing it, take a permission each', (is_superuser, is_staff, sends, forces) => {
  const permissions = [
    ...(sends ? ['notifications:send:one_off_notice'] : []),
    ...(forces ? ['notifications:force:one_off_notice'] : []),
  ]
  const me = { is_superuser, is_staff, permissions } as Parameters<typeof maySendOneOffNotices>[0]
  expect(maySendOneOffNotices(me)).toBe(is_superuser || sends)
  expect(mayForceOneOffNotices(me)).toBe(is_superuser || forces)
  expect(maySeeOneOffNotices(me)).toBe(is_staff || is_superuser || sends)
})
