import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { SearchFilter } from '@/components/app/Filters/SearchFilter'
import { ANY, type Asked, filtersFor, queryFrom } from '@/components/app/Filters/filterSpec'
import { LISTING_PAGE_SIZE, emptyLine, pageFrom, pagedQueryFrom } from '@/components/app/Filters/paging'
import { useFilterParams } from '@/components/app/Filters/useFilterParams'
import { SortableHeader } from '@/components/app/SortableHeader'

import { personLabel } from '@/lib/names'

import { freshDom } from '../../support/dom'
import { calls, navigation } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

type Query = { status?: string; is_active?: boolean; search?: string; owner?: string; ordering?: string }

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

  for (const source of ['people', 'groups'] as const)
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
        expect(url.pathname).toBe(source === 'people' ? '/v0/users/' : '/v0/groups/')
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
