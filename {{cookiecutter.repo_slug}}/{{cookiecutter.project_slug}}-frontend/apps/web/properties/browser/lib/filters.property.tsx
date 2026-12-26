import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { SearchFilter } from '@/components/app/Filters/SearchFilter'
import { ANY, type Asked, filtersFor, queryFrom } from '@/components/app/Filters/filterSpec'
import { LISTING_PAGE_SIZE, emptyLine, pageFrom, pagedQueryFrom } from '@/components/app/Filters/paging'
import { useFilterParams } from '@/components/app/Filters/useFilterParams'
import { SortableHeader } from '@/components/app/SortableHeader'

import { personLabel } from '@/lib/names'
import { peopleFilters } from '@/lib/peopleFilters'

import { freshDom } from '../../support/dom'
import { calls, navigation } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

type Query = {
  status?: string
  is_active?: boolean
  search?: string
  since?: string
  owner?: string
  tags?: string[]
  tags_match?: 'any' | 'all'
  tagged?: boolean
  ordering?: string
}

const word = fc.stringMatching(/^[a-z]{1,8}$/)

describe('a listing filter', () => {
  test.prop([
    fc.uniqueArray(word, { minLength: 1, maxLength: 4 }),
    fc.option(fc.oneof(word, fc.array(word)), { nil: undefined }),
    fc.boolean(),
    fc.nat(),
  ])('passes on only a value one of its options offers', (values, drawn, offered, pick) => {
    // An offered value drawn half the time: a random word is almost never one of the options.
    const held = offered ? values[pick % values.length] : drawn
    const status = filtersFor<Query>().on({
      name: 'status',
      label: 'Status',
      anyLabel: 'Any',
      options: values.map((value) => ({ value, label: value })),
    })
    const asked: Asked = { status: held }
    expect(queryFrom([status], asked)).toEqual(
      typeof held === 'string' && values.includes(held) ? { status: held } : {}
    )
  })

  test.prop([fc.constantFrom('true', 'false', 'yes', '', undefined)])(
    'reads a yes-or-no filter as a boolean',
    (held) => {
      const active = filtersFor<Query>().boolean({
        name: 'is_active',
        label: 'Active',
        anyLabel: 'Any',
        yes: 'Yes',
        no: 'No',
      })
      expect(active.options.map((option) => option.value)).toEqual(['true', 'false'])
      const expected = held === 'true' || held === 'false' ? { is_active: held === 'true' } : {}
      expect(queryFrom([active], { is_active: held })).toEqual(expected)
      expect(queryFrom([active])).toEqual({})
    }
  )

  test.prop([fc.oneof(fc.integer({ min: -5, max: 500 }).map(String), fc.string(), fc.constant(undefined))])(
    'asks for the page the address names, or the first for anything that is not a page',
    (page) => {
      const number = Number(page)
      const expected = Number.isInteger(number) && number > 0 ? number : 1
      expect(pageFrom({ page })).toBe(expected)
      expect(pagedQueryFrom([], { page })).toEqual({ page: expected, page_size: LISTING_PAGE_SIZE })
      expect(pageFrom()).toBe(1)
      expect(pagedQueryFrom([])).toEqual({ page: 1, page_size: LISTING_PAGE_SIZE })
    }
  )
})

describe('a listing filter that takes any text', () => {
  // Blank, padded, or repeated as Next hands a field given twice.
  const typed = fc.oneof(
    fc
      .tuple(fc.constantFrom('', ' '), fc.oneof(fc.constant(''), word), fc.constantFrom('', '  '))
      .map((parts) => parts.join('')),
    fc.array(word, { minLength: 1, maxLength: 2 }),
    fc.constant(undefined)
  )
  for (const kind of ['search', 'remote'] as const)
    test.prop([typed], { examples: [[' ada '], ['  '], [['a', 'b']]] })(
      `passes on whatever text it holds, trimmed, and nothing blank or repeated: ${kind}`,
      (held) => {
        const filters = filtersFor<Query>()
        const spec =
          kind === 'search'
            ? filters.search({ name: 'search', label: 'Search', placeholder: '' })
            : filters.remote({ name: 'search', label: 'Owner', anyLabel: 'Anyone', source: 'people' })
        const text = typeof held === 'string' ? held.trim() : ''
        expect(queryFrom([spec], { search: held })).toEqual(text ? { search: text } : {})
      }
    )

  for (const source of ['people', 'groups', 'labels'] as const)
    test.prop([fc.oneof(fc.constant(''), word), fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 }), word])(
      `searches its source a page at a time, naming each row it finds: ${source}`,
      async (term, page, pages, found) => {
        const row = { id: 'r1', name: found, email: `${found}@x.test`, username: found, first_name: '', last_name: '' }
        const sent = vi.fn(
          async () =>
            new Response(JSON.stringify({ total_pages: pages, results: [row] }), {
              headers: { 'Content-Type': 'application/json' },
            })
        )
        vi.stubGlobal('fetch', sent)

        const answer = await REMOTE_SOURCES[source](term, page)

        const url = new URL((calls(sent)[0][0] as Request).url)
        expect(url.pathname).toBe({ people: '/v0/users/', groups: '/v0/groups/', labels: '/v0/labels/' }[source])
        expect(Object.fromEntries(url.searchParams)).toEqual({
          ...(term ? { search: term } : {}),
          page: String(page),
          page_size: String(LISTING_PAGE_SIZE),
        })
        const label = source === 'people' ? personLabel(row) : found
        expect(answer).toEqual({ options: [{ value: 'r1', label }], hasMore: page < pages })
      }
    )
})

describe('a listing filter on several values', () => {
  const VALUES = ['a', 'b', 'c']
  const tags = filtersFor<Query>().many({
    name: 'tags',
    match: 'tags_match',
    presence: 'tagged',
    label: 'Tags',
    anyLabel: 'All rows',
    words: { none: 'Without a tag', some: 'With any tag', these: 'With these' },
    options: VALUES.map((value) => ({ value, label: `Tag ${value}` })),
  })
  const plain = filtersFor<Query>().many({
    name: 'tags',
    match: 'tags_match',
    label: 'Tags',
    anyLabel: 'All rows',
    words: { these: 'With these' },
    options: tags.options,
  })
  const held = fc.record({
    tags: fc.option(fc.array(fc.constantFrom(...VALUES, 'gone'), { maxLength: 4 }), { nil: undefined }),
    tags_match: fc.constantFrom('any', 'all', 'most', undefined),
    tagged: fc.constantFrom('true', 'false', 'perhaps', undefined),
  })

  test.prop([held, fc.boolean()], {
    examples: [
      [{ tags: ['b', 'a', 'b'], tags_match: 'all', tagged: 'false' }, true],
      [{ tags: ['a'], tags_match: 'all', tagged: undefined }, true],
      [{ tags: undefined, tags_match: undefined, tagged: 'true' }, true],
      [{ tags: ['gone'], tags_match: undefined, tagged: 'false' }, true],
      [{ tags: [], tags_match: undefined, tagged: 'perhaps' }, true],
      [{ tags: [], tags_match: undefined, tagged: 'true' }, false],
    ],
  })('sends the values it offers, all of them only for two, and else whether there is one', (asked, knows) => {
    const values = VALUES.filter((value) => asked.tags?.includes(value))
    const has = knows && (asked.tagged === 'true' || asked.tagged === 'false')
    let sent: Query = has ? { tagged: asked.tagged === 'true' } : {}
    if (values.length > 0) sent = { tags: values }
    if (values.length > 1 && asked.tags_match === 'all') sent.tags_match = 'all'

    expect(queryFrom([knows ? tags : plain], asked)).toEqual(sent)
  })

  const pressable = (name: string) =>
    (screen.queryByRole('radio', { name }) ?? screen.queryByRole('checkbox', { name })) as HTMLInputElement | null
  const act = fc.oneof(
    fc.constantFrom('All rows', 'Without a tag', 'With any tag', 'With these', 'Any of them', 'All of them'),
    fc.constantFrom(...VALUES.map((value) => `Tag ${value}`))
  )
  test.prop([fc.array(act, { minLength: 1, maxLength: 6 }), fc.boolean()], {
    examples: [
      [['With these', 'Tag b', 'Tag a', 'All of them', 'Tag c', 'Tag a', 'Tag c', 'Tag b'], true],
      [['Without a tag', 'With any tag', 'With these', 'Tag a', 'All rows'], true],
      [['With these', 'Tag a', 'Tag b', 'All of them', 'Any of them'], false],
    ],
  })('leaves an address that sends just what it shows, whatever is pressed', (acts, knows) => {
    freshDom()
    const spec = knows ? tags : plain
    navigation.pathname = '/admin/things'
    navigation.searchParams = new URLSearchParams('search=ada&page=2')
    const view = render(<ResourceFilters specs={[spec]} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tags/ }))
    for (const name of acts) {
      const control = pressable(name)
      if (!control) continue
      navigation.push.mockClear()
      fireEvent.click(control)
      const pushed = navigation.push.mock.calls.at(-1)
      if (!pushed) continue
      navigation.searchParams = new URL(pushed[0], 'http://x').searchParams
      view.rerender(<ResourceFilters specs={[spec]} />)
    }

    const params = navigation.searchParams
    const asked: Asked = {
      tags: params.getAll('tags'),
      tags_match: params.get('tags_match') ?? undefined,
      tagged: params.get('tagged') ?? undefined,
    }
    const on = (name: string) => pressable(name)?.checked
    const ticked = VALUES.filter((value) => on(`Tag ${value}`))
    let sent: Query = {}
    if (on('With any tag')) sent = { tagged: true }
    if (on('Without a tag')) sent = { tagged: false }
    if (ticked.length > 0) sent = { tags: ticked }
    if (on('All of them')) sent.tags_match = 'all'
    expect(queryFrom([spec], asked)).toEqual(sent)
    expect(params.get('search')).toBe('ada')
  })
})

describe('filters folded away', () => {
  const filters = filtersFor<Query>()
  const specs = (chosen?: string) => [
    filters.search({ name: 'search', label: 'Search', placeholder: '' }),
    filters.on({ name: 'status', label: 'Status', anyLabel: 'Any', options: [{ value: 'a', label: 'A' }] }),
    filters.boolean({ name: 'is_active', label: 'Active', anyLabel: 'Any', yes: 'Yes', no: 'No' }),
    filters.date({ name: 'since', label: 'Since' }),
    filters.remote({ name: 'owner', label: 'Owner', anyLabel: 'Anyone', source: 'people', valueLabel: chosen }),
    filters.many({
      name: 'tags',
      match: 'tags_match',
      presence: 'tagged',
      label: 'Tags',
      anyLabel: 'All rows',
      words: { none: 'Without a tag', some: 'With any tag', these: 'With these' },
      options: [
        { value: 'a', label: 'Tag a' },
        { value: 'b', label: 'Tag b' },
      ],
    }),
  ]
  const held = fc.record({
    status: fc.constantFrom('a', ''),
    since: fc.constantFrom('2026-01-02', '2026-02-30', ''),
    owner: fc.constantFrom('u1', ''),
    tags: fc.subarray(['a', 'b', 'gone']),
    tagged: fc.constantFrom('true', 'false', 'perhaps', ''),
  })
  const asked = (params: URLSearchParams): Asked =>
    Object.fromEntries(
      [...new Set(params.keys())]
        .map((name) => [name, params.getAll(name)])
        .map(([name, all]) => [name, all.length > 1 ? all : all[0]])
    )

  test.prop([held, fc.option(word, { nil: undefined }), fc.nat()], {
    examples: [
      [{ status: 'a', since: '2026-01-02', owner: 'u1', tags: ['a', 'b'], tagged: '' }, 'ada', 0],
      [{ status: '', since: '', owner: 'u1', tags: [], tagged: 'true' }, undefined, 1],
      [{ status: '', since: '', owner: '', tags: [], tagged: 'false' }, undefined, 0],
      [{ status: 'a', since: '', owner: '', tags: ['gone'], tagged: 'perhaps' }, undefined, 0],
    ],
  })('have a tag each while they narrow anything, which takes off that one alone', (drawn, chosen, pick) => {
    freshDom()
    navigation.pathname = '/admin/things'
    navigation.searchParams = new URLSearchParams(
      Object.entries(drawn).flatMap(([name, value]) =>
        [value]
          .flat()
          .filter(Boolean)
          .map((each) => [name, each])
      )
    )
    const declared = specs(chosen)
    const before = asked(navigation.searchParams)
    const narrowing = declared.slice(3).filter((spec) => Object.keys(queryFrom([spec], before)).length > 0)
    navigation.push.mockClear()
    render(<ResourceFilters specs={declared} />)

    const tags = screen.queryAllByRole('button', { name: /^Remove / })
    expect(tags.map((tag) => tag.textContent!.split(/:| Jan/)[0])).toEqual(narrowing.map((spec) => spec.label))
    if (narrowing.length > 0) {
      const at = pick % narrowing.length
      fireEvent.click(tags[at])
      const left = asked(new URL(navigation.push.mock.calls[0][0], 'http://x').searchParams)
      expect(queryFrom([narrowing[at]], left)).toEqual({})
      const others = declared.filter((spec) => spec !== narrowing[at])
      expect(queryFrom(others, left)).toEqual(queryFrom(others, before))
      navigation.push.mockClear()
      fireEvent.click(screen.getByRole('button', { name: 'Clear these' }))
      const cleared = asked(new URL(navigation.push.mock.calls[0][0], 'http://x').searchParams)
      expect(queryFrom(declared, cleared)).toEqual(queryFrom(declared.slice(0, 3), before))
    }

    fireEvent.click(screen.getByRole('button', { name: /^More filters/ }))
    expect(screen.queryAllByRole('button', { name: /^Remove / })).toEqual([])
    expect((screen.getByLabelText('Since') as HTMLInputElement).type).toBe('date')
  })
})

describe('an empty listing', () => {
  test.prop([fc.constantFrom('true', 'false', 'yes', '', undefined), fc.constantFrom('2', undefined)], {
    examples: [
      ['true', undefined],
      [undefined, '2'],
    ],
  })('says none match only while a filter it declares narrows it', (held, page) => {
    const active = filtersFor<Query>().boolean({
      name: 'is_active',
      label: 'Active',
      anyLabel: 'Any',
      yes: 'Y',
      no: 'N',
    })
    const narrowed = held === 'true' || held === 'false'

    expect(emptyLine([active], { is_active: held, page }, 'none', 'no match')).toBe(narrowed ? 'no match' : 'none')
  })
})

test.prop([fc.subarray(['en', 'de', 'tr'])])(
  'people are narrowed by language only where there is a choice of one',
  async (spoken) => {
    const api = { labels: async () => ({}), groups: async () => ({}) }
    const specs = await peopleFilters(api as never, ((key: string) => key) as never, spoken as never)
    const language = specs.find((spec) => spec.name === 'language')
    expect(language?.options.map((option) => option.value) ?? []).toEqual(spoken.length > 1 ? spoken : [])
  }
)

describe('a filter on a day', () => {
  const since = filtersFor<Query>().date({ name: 'since', label: 'Since' })
  test.prop([fc.date({ min: new Date('1970-01-01'), max: new Date('2100-01-01'), noInvalidDate: true }), word])(
    'sends a day there is, and nothing for anything else',
    (when, junk) => {
      const day = when.toISOString().slice(0, 10)
      expect(queryFrom([since], { since: day })).toEqual({ since: day })
      for (const held of [
        undefined,
        [day],
        junk,
        `${day}${junk}x`,
        `${day.slice(0, 5)}02-30`,
        `${day.slice(0, 5)}13-01`,
      ])
        expect(queryFrom([since], { since: held })).toEqual({})
    }
  )
})

describe("a listing's filter bar", () => {
  const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'
  test.prop(
    [fc.constantFrom('people' as const, 'groups' as const), fc.option(fc.uuid(), { nil: '' }), fc.boolean(), word],
    {
      examples: [
        ['people', '', false, 'ada'],
        ['groups', id, true, 'ops'],
        ['people', id, false, 'bo'],
      ],
    }
  )(
    'shows a control per declared filter but the ordering, and a remote one puts the row picked in the address',
    async (source, held, labelled, found) => {
      freshDom()
      navigation.pathname = '/admin/things'
      navigation.searchParams = new URLSearchParams(held ? { owner: held } : {})
      const row = { id: 'r1', name: found, email: `${found}@x.test`, username: found, first_name: '', last_name: '' }
      const sent = vi.fn(
        async () =>
          new Response(JSON.stringify({ total_pages: 1, results: [row] }), {
            headers: { 'Content-Type': 'application/json' },
          })
      )
      vi.stubGlobal('fetch', sent)
      const filters = filtersFor<Query>()
      render(
        <ResourceFilters
          specs={[
            filters.ordering({ name: 'ordering', fields: ['status'] }),
            filters.search({ name: 'search', label: 'Search', placeholder: '' }),
            filters.date({ name: 'since', label: 'Since' }),
            filters.remote({
              name: 'owner',
              label: 'Owner',
              anyLabel: 'Anyone',
              source,
              valueLabel: held && labelled ? 'Chosen' : undefined,
            }),
            filters.on({ name: 'status', label: 'Status', anyLabel: 'Any', options: [{ value: 'a', label: 'A' }] }),
          ]}
        />
      )
      expect(screen.getByLabelText('Search')).toBeTruthy()
      expect(screen.getByLabelText('Status').tagName).toBe('SELECT')
      fireEvent.change(screen.getByLabelText('Since'), { target: { value: '2026-01-02' } })
      expect(new URL(navigation.push.mock.calls[0][0], 'http://x').searchParams.get('since')).toBe('2026-01-02')
      navigation.push.mockClear()
      const picker = screen.getByRole('combobox', { name: 'Owner' }) as HTMLInputElement
      expect(picker.value).toBe(held && labelled ? 'Chosen' : held || 'Anyone')

      fireEvent.focus(picker)
      const label = source === 'people' ? personLabel(row) : found
      const option = await screen.findByRole('option', { name: label }, { timeout: 2000 })
      expect(new URL((calls(sent)[0][0] as Request).url).pathname).toBe(
        source === 'people' ? '/v0/users/' : '/v0/groups/'
      )
      fireEvent.click(option)
      await waitFor(() => expect(navigation.push).toHaveBeenCalled())
      const pushed = new URL(navigation.push.mock.calls[0][0], 'http://x')
      expect(pushed.pathname).toBe('/admin/things')
      expect(pushed.searchParams.get('owner')).toBe('r1')
    }
  )
})

describe('the filters in the address bar', () => {
  test.prop([
    fc.stringMatching(/^(\/[a-z0-9-]{1,8}){1,3}$/),
    fc.dictionary(word, word, { maxKeys: 3 }),
    word,
    fc.oneof(word, fc.constant(ANY), fc.constant('')),
  ])('change one parameter, keep the rest, and go back to the first page', (pathname, held, name, value) => {
    navigation.push.mockClear()
    navigation.pathname = pathname
    navigation.searchParams = new URLSearchParams({ ...held, page: '3' })
    const { result } = renderHook(() => useFilterParams())

    expect(result.current.held(name)).toBe(held[name] ?? '')
    result.current.show(name, value)

    const pushed = new URL(navigation.push.mock.calls[0][0], 'http://x')
    expect(pushed.pathname).toBe(pathname)
    expect(pushed.searchParams.get('page')).toBeNull()
    expect(pushed.searchParams.get(name)).toBe(value && value !== ANY ? value : null)
    for (const [other, kept] of Object.entries(held))
      if (other !== name) expect(pushed.searchParams.get(other)).toBe(kept)
  })
})

describe('a sortable column', () => {
  const ORDER = ['none', 'ascending', 'descending'] as const
  test.prop([word, fc.constantFrom<(typeof ORDER)[number] | 'another column'>(...ORDER, 'another column')])(
    'says how the listing is sorted by it, and turns it the next way round: by it, back, then unsorted',
    (field, held) => {
      freshDom()
      const asked = { ascending: field, descending: `-${field}`, 'another column': `${field}x` }[held as string]
      navigation.searchParams = new URLSearchParams(asked ? { ordering: asked } : {})
      render(
        <table>
          <thead>
            <tr>
              <SortableHeader field={field} label="Column" />
            </tr>
          </thead>
        </table>
      )
      const direction = held === 'another column' ? 'none' : held
      expect(screen.getByRole('columnheader').getAttribute('aria-sort')).toBe(direction)

      fireEvent.click(screen.getByRole('button', { name: 'Column' }))
      const next = ORDER[(ORDER.indexOf(direction) + 1) % ORDER.length]
      const pushed = new URL(navigation.push.mock.calls[0][0], 'http://x').searchParams.get('ordering')
      expect(pushed).toBe({ none: null, ascending: field, descending: `-${field}` }[next])
    }
  )
})

describe('a search box', () => {
  test.prop([
    fc.oneof(fc.constant(''), word),
    fc.array(
      fc.oneof(
        word,
        word.map((typed) => ` ${typed} `),
        fc.constant('')
      ),
      { minLength: 1, maxLength: 3 }
    ),
  ])(
    'puts what was last typed in the address once typing pauses, unless the address holds it already',
    (held, typing) => {
      freshDom()
      vi.useFakeTimers()
      navigation.searchParams = new URLSearchParams(held ? { search: held } : {})
      render(<SearchFilter name="search" label="Search" />)
      for (const typed of typing) fireEvent.change(screen.getByLabelText('Search'), { target: { value: typed } })
      expect(navigation.push).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(300))
      vi.useRealTimers()

      const last = typing.at(-1)!.trim()
      const pushed = navigation.push.mock.calls.map(([url]) => new URL(url, 'http://x').searchParams.get('search'))
      expect(pushed).toEqual(last === held ? [] : [last || null])
    }
  )
})
