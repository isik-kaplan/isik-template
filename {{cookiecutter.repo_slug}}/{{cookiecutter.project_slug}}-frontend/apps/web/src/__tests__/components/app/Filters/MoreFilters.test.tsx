import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { filtersFor } from '@/components/app/Filters/filterSpec'

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/people',
  useSearchParams: () => new URLSearchParams(search),
}))

type Query = {
  search?: string
  staff?: boolean
  role?: string
  language?: string
  owner?: string
  tags?: string[]
  tags_match?: 'any' | 'all'
  tagged?: boolean
  groups?: string[]
  groups_match?: 'any' | 'all'
  from?: string
  ordering?: string
}
const declare = filtersFor<Query>()
const FIRST = [
  declare.search({ name: 'search', label: 'Search', placeholder: '' }),
  declare.boolean({ name: 'staff', label: 'Staff', anyLabel: 'Any', yes: 'Staff', no: 'Not staff' }),
  declare.one({ name: 'role', label: 'Role', anyLabel: 'Any', options: [{ value: 'a', label: 'Author' }] }),
]
const language = declare.one({
  name: 'language',
  label: 'Language',
  anyLabel: 'Any',
  options: [
    { value: 'en', label: 'English' },
    { value: 'de', label: 'Deutsch' },
  ],
})
const from = declare.date({ name: 'from', label: 'Joined from' })
const ordering = declare.ordering({ name: 'ordering', fields: ['name'] })
const owner = (valueLabel?: string) =>
  declare.remote({ name: 'owner', label: 'Owner', anyLabel: 'Anyone', source: 'people', valueLabel })
const tags = declare.many({
  name: 'tags',
  match: 'tags_match',
  presence: 'tagged',
  label: 'Tags',
  anyLabel: 'Everyone',
  words: { none: 'Without a tag', some: 'With any tag', these: 'With these' },
  options: [
    { value: 'x', label: 'X' },
    { value: 'y', label: 'Y' },
  ],
})
const groups = declare.many({
  name: 'groups',
  match: 'groups_match',
  label: 'Groups',
  anyLabel: 'Everyone',
  words: { these: 'These' },
  options: [{ value: 'g', label: 'Writers' }],
})
const SPECS = [...FIRST, language, from, owner(), tags, groups, ordering]

function show(at = '', specs = SPECS) {
  search = at
  return render(
    <ResourceFilters specs={specs}>
      <button type="button">Extra</button>
    </ResourceFilters>
  )
}
const tagsShown = () => screen.queryAllByRole('button', { name: /^Remove / }).map((tag) => tag.textContent)

describe('a listing with many filters', () => {
  beforeEach(() => push.mockClear())

  it('folds all but the first three away, and unfolds them beneath', () => {
    show()

    expect(screen.getByLabelText('Search')).toBeTruthy()
    expect(screen.getByLabelText('Role')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Extra' })).toBeTruthy()
    expect(screen.queryByLabelText('Language')).toBeNull()
    const more = screen.getByRole('button', { name: 'More filters' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    expect(more.getAttribute('aria-controls')).toBeNull()
    expect(more.querySelector('svg')?.getAttribute('class')).not.toContain('rotate-180')
    expect(screen.queryByRole('button', { name: 'Clear these' })).toBeNull()

    fireEvent.click(more)

    const fewer = screen.getByRole('button', { name: 'Fewer filters' })
    expect(fewer.getAttribute('aria-expanded')).toBe('true')
    expect(fewer.querySelector('svg')?.getAttribute('class')).toMatch(/size-4 rotate-180/)
    const panel = document.getElementById(fewer.getAttribute('aria-controls')!)!
    expect(panel.contains(screen.getByLabelText('Language'))).toBe(true)
    expect(panel.contains(screen.getByLabelText('Joined from'))).toBe(true)
    expect(panel.contains(screen.getByLabelText('Role'))).toBe(false)

    fireEvent.click(fewer)
    expect(screen.queryByLabelText('Language')).toBeNull()
  })

  it.each([
    [5, 0],
    [6, 1],
  ])('with %i filters beside the sorting has %i buttons to unfold more', (many, buttons) => {
    show('', [...[...FIRST, language, from, tags].slice(0, many), ordering])

    expect(screen.queryAllByRole('button', { name: 'More filters' })).toHaveLength(buttons)
  })

  it.each([
    ['language=en', ['Language: English']],
    ['language=xx&from=2026-02-30&tagged=perhaps&groups=gone', []],
    ['language=en&language=de', []],
    ['from=2026-12-01', ['Joined from Dec 1, 2026']],
    ['owner=u1', ['Owner: u1']],
    ['tags=y&tags=x', ['Tags: X, Y']],
    ['tagged=true', ['Tags: With any tag']],
    ['tagged=false', ['Tags: Without a tag']],
    ['groups=g', ['Groups: Writers']],
    // Those always in sight say so themselves.
    ['staff=true&search=ada&role=a', []],
    ['language=de&from=2026-12-01', ['Language: Deutsch', 'Joined from Dec 1, 2026']],
  ])('tells what is folded away and narrows it: %s', (at, told) => {
    show(at)

    expect(tagsShown()).toEqual(told)
    const count = told.length || ''
    expect(screen.getByRole('button', { name: /^More filters/ }).textContent).toBe(`More filters${count}`)
  })

  it('names a picked row by what it reads as', () => {
    show('owner=u1', [...FIRST, language, from, owner('Ada')])

    expect(tagsShown()).toEqual(['Owner: Ada'])
  })

  it('takes one off by its tag, with every parameter it owns, and leaves the rest', () => {
    show('search=ada&tags=x&tags=y&tags_match=all&language=en&page=3')

    fireEvent.click(screen.getByRole('button', { name: 'Remove Tags: X, Y' }))

    expect(push).toHaveBeenCalledExactlyOnceWith('/people?search=ada&language=en')
  })

  it("leaves every parameter that is not the filter's own", () => {
    show('language=en&undefined=kept')

    fireEvent.click(screen.getByRole('button', { name: 'Remove Language: English' }))

    expect(push).toHaveBeenCalledExactlyOnceWith('/people?undefined=kept')
  })

  it('takes off all that are folded away at once, and none in sight', () => {
    show('staff=true&tagged=true&language=en&from=2026-12-01')

    fireEvent.click(screen.getByRole('button', { name: 'Clear these' }))

    expect(push).toHaveBeenCalledExactlyOnceWith('/people?staff=true')
  })

  it('shows no tags while unfolded, where the filters say it themselves', () => {
    show('language=en')
    fireEvent.click(screen.getByRole('button', { name: /^More filters/ }))

    expect(tagsShown()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Clear these' })).toBeNull()
    expect(screen.getByRole('button', { name: /^Fewer filters/ }).textContent).toBe('Fewer filters1')
  })
})
