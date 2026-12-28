import { type Page, listing } from '@/components/app-admin/pages/listing'
import { rowsOf } from '@/components/app-admin/pages/resource'

import type { Translate } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

const groups = rowsOf({ list: 'groups', words: () => ({ title: 'Groups', empty: 'None yet.' }) })
const read = vi.fn()
const page = {
  api: { groups: read },
  me: {},
  t: ((key: string) => key) as unknown as Translate,
  language: 'en',
  asked: {},
  more: undefined,
} as unknown as Page<undefined>

it('draws no filter row where nothing narrows it, and says so when there is nothing or no answer', async () => {
  for (const [data, answered] of [
    [{ results: [], total_pages: 0 }, true],
    [undefined, false],
  ] as const) {
    read.mockResolvedValue({ data })
    const listed = await listing(groups, page, { fields: (show) => [show.text('name', 'Name')] })
    expect(listed.answered).toBe(answered)
    const { container, unmount } = render(listed.body)
    expect(screen.getByText('None yet.')).toBeTruthy()
    expect(container.querySelector('.items-end')).toBeNull()
    unmount()
  }
})
