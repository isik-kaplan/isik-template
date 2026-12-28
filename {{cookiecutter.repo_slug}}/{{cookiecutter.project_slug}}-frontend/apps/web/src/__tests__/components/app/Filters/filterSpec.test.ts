import { filtersFor, pagedQueryFrom } from '@/components/app/Filters/filterSpec'

import { expect, it } from 'vitest'

it('sends the declared filters, the page, and the one shared page size', () => {
  const specs = [filtersFor<{ search?: string }>().search({ name: 'search', label: 'Search', placeholder: 'Name' })]

  expect(pagedQueryFrom(specs, { search: ' ada ', page: '3', page_size: '900' })).toEqual({
    search: 'ada',
    page: 3,
    page_size: 25,
  })
  expect(pagedQueryFrom(specs)).toEqual({ page: 1, page_size: 25 })
})
