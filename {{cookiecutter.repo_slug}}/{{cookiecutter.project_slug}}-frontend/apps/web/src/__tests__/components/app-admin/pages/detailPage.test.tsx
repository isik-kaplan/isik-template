import { detailPage } from '@/components/app-admin/pages/detailPage'
import { kind } from '@/components/app-admin/pages/resource'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({ me: async () => ({ data: { is_superuser: true, permissions: [] } }) }),
}))

type Thing = { id: string; name: string }
const things = kind<Thing>({
  one: async (_api, id) => ({ data: id === 't1' ? { id, name: 'Lamp' } : undefined, response: new Response() }),
  path: '/things',
  see: () => true,
  named: ({ name }) => name,
  words: () => ({ back: 'All things' }),
})
type Detail = Parameters<typeof detailPage<Thing>>[1]
const opened = async (detail: Detail, id = 't1') =>
  render(await detailPage<Thing>(things, detail)({ params: Promise.resolve({ id }) }))

const fields: Detail['fields'] = (show) => [show.text('name', 'Name')]
const main = () => <p>main</p>
/** What holds this, and what stands beside it there. */
const beside = (said: string) => [...screen.getByText(said).parentElement!.children].map((each) => each.textContent)

it('puts what goes under the panel beside the main column', async () => {
  await opened({ fields, main, aside: () => <p>aside</p>, children: () => <p>under</p> })

  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lamp')
  expect(beside('main')).toEqual(['main'])
  expect(beside('aside')).toEqual(['NameLamp', 'aside'])
  expect(screen.getByText('under').parentElement!.contains(screen.getByText('main'))).toBe(true)
})

it('leaves the panel alone beside the main column with nothing under it, and alone without one', async () => {
  const { unmount } = await opened({ fields, main })
  expect([...screen.getByText('main').parentElement!.parentElement!.children].map((each) => each.textContent)).toEqual([
    'main',
    'NameLamp',
  ])
  unmount()

  await opened({ fields, title: () => 'A lamp' })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('A lamp')
  expect(screen.getByText('Lamp')).toBeTruthy()
  expect(screen.queryByText('main')).toBeNull()
})

it('is not found for a row there is not, or for whoever may not see it', async () => {
  await expect(opened({}, 'gone')).rejects.toThrow('NEXT_NOT_FOUND')
  await expect(opened({ see: () => false })).rejects.toThrow('NEXT_NOT_FOUND')
})
