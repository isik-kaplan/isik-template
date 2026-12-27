import { type FilterSpec, queryFrom } from '@/components/app/Filters/filterSpec'

import type { Translate } from '@/i18n/config'
import { type PeopleQuery, audienceFrom, audienceKey, audienceQuery, peopleFilters, shows } from '@/lib/peopleFilters'

import { describe, expect, it, vi } from 'vitest'

{% if cookiecutter.phone != "excluded" -%}
const phoneRequirement = vi.hoisted(() => vi.fn(() => 'none'))
vi.mock('@/config/phone', () => ({ phoneRequirement }))

{% endif -%}
const t = ((key: string) => key) as unknown as Translate
const api = (labels: unknown, groups: unknown) => {
  const read = { labels: vi.fn(async () => ({ data: labels })), groups: vi.fn(async () => ({ data: groups })) }
  return read as unknown as Parameters<typeof peopleFilters>[0] & typeof read
}
const LABELS = {
  results: [
    { slug: 'press', name: 'Press' },
    { slug: 'partner', name: 'Partner' },
  ],
}
const GROUPS = { results: [{ id: 'g1', name: 'Editors' }] }
const named = (specs: FilterSpec<PeopleQuery>[]) => specs.map((spec) => spec.name)

describe('peopleFilters', () => {
  it('offers labels by slug, groups by id and languages by name', async () => {
    const read = api(LABELS, GROUPS)
    const specs = await peopleFilters(read, t, ['en', 'de'] as never)
    const spec = (name: string) => specs.find((each) => each.name === name)!

    expect(read.labels).toHaveBeenCalledWith({ page_size: 100 })
    expect(read.groups).toHaveBeenCalledWith({ page_size: 100 })
    expect(spec('labels')).toMatchObject({
      options: [
        { value: 'press', label: 'Press' },
        { value: 'partner', label: 'Partner' },
      ],
      match: 'labels_match',
      presence: 'labelled',
      words: {
        none: 'auth:peopleLabelsNone',
        some: 'auth:peopleLabelsSome',
        these: 'auth:peopleLabelsThese',
      },
    })
    expect(spec('groups')).toMatchObject({
      label: 'auth:adminGroups',
      anyLabel: 'auth:peopleLabelsEveryone',
      options: [{ value: 'g1', label: 'Editors' }],
      match: 'groups_match',
      words: { these: 'auth:peopleGroupsThese' },
    })
    expect(spec('language')).toMatchObject({
      label: 'auth:peopleLanguageFilter',
      options: [
        { value: 'en', label: 'English' },
        { value: 'de', label: 'Deutsch' },
      ],
    })
  })

{%- if cookiecutter.phone != "excluded" %}
  it.each([
    ['none', 'auth:peopleSearchPlaceholder'],
    ['optional', 'auth:peopleSearchPlaceholderPhone'],
    ['required', 'auth:peopleSearchPlaceholderPhone'],
  ])('says what the search looks through with phone numbers %s', async (phones, placeholder) => {
    phoneRequirement.mockReturnValueOnce(phones)

    expect((await peopleFilters(api(LABELS, GROUPS), t))[0]).toMatchObject({ name: 'search', placeholder })
  })
{%- endif %}

  it.each([
    ['none there are', { results: [] }, { results: [] }],
    ['none that could be read', undefined, undefined],
  ])('leaves out labels, groups and languages with %s to choose', async (_case, labels, groups) => {
    expect(named(await peopleFilters(api(labels, groups), t, ['en']))).toEqual([
      'search',
      'is_active',
      'is_staff',
      'second_factor',
      'email_confirmed',
      'email_refused',
      'joined_from',
      'joined_until',
      'used_from',
      'used_until',
    ])
  })
})

describe('an audience', () => {
  it('is what the filters send, every value as text, and never the order of a list', async () => {
    const specs = [
      ...(await peopleFilters(api(LABELS, GROUPS), t)),
      { name: 'ordering', kind: 'ordering', options: [{ value: 'email', label: '' }] } as FilterSpec<PeopleQuery>,
    ]
    const asked = {
      search: ' ada ',
      is_staff: 'true',
      labels: ['press', 'gone'],
      used_from: '2026-01-02',
      ordering: 'email',
    }

    expect(queryFrom(specs, asked)).toMatchObject({ ordering: 'email' })
    expect(audienceFrom(specs, asked)).toEqual({
      search: ['ada'],
      is_staff: ['true'],
      labels: ['press'],
      used_from: ['2026-01-02'],
    })
  })

  it.each([
    [{}, true],
    [{ is_staff: ['true'], used_from: ['2026-01-02'], labels: ['press'] }, true],
    [{ labels: ['partner', 'press'] }, true],
    [{ is_staff: ['true'], labels: ['gone'] }, false],
    [{ labels: ['press', 'gone'] }, false],
    [{ is_superuser: ['true'] }, false],
  ])('%j can be shown whole by the filters: %s', async (audience, whole) => {
    expect(shows(await peopleFilters(api(LABELS, GROUPS), t), audience)).toBe(whole)
  })

  it('goes back into an address, a value at a time', () => {
    expect(String(audienceQuery({ labels: ['a', 'b'], is_staff: ['true'] }))).toBe('labels=a&labels=b&is_staff=true')
  })

  it('reads the same in any order, and otherwise not', () => {
    const one = { labels: ['b', 'a'], is_staff: ['true'] }
    expect(audienceKey(one)).toBe(audienceKey({ is_staff: ['true'], labels: ['a', 'b'] }))
    expect(audienceKey(one)).not.toBe(audienceKey({ labels: ['a', 'b'] }))
    expect(one.labels).toEqual(['b', 'a'])
  })
})
