import { newPage } from '@/components/app-admin/pages/newPage'
import { resource } from '@/components/app-admin/pages/resource'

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

it('is there for nobody when the resource says nobody may change it', async () => {
  const labels = resource({
    list: 'labels',
    one: (api, id) => api.label(id),
    path: '/labels',
    see: () => true,
    named: (label) => label.name,
    words: () => ({ title: 'Labels', empty: 'None', noMatches: 'None', back: 'Back' }),
  })

  await expect(newPage(labels, () => 'a form')()).rejects.toThrow('NEXT_NOT_FOUND')
})
