import OfflinePage, { generateMetadata } from '@/app/offline/page'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))

it('holds nothing of anybody as the server sends it, and is titled', async () => {
  render(await OfflinePage())

  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Working offline')
  expect(screen.getByRole('main').textContent).toBe('Working offlineOpening your copy…')
  expect(await generateMetadata()).toEqual({ title: 'Working offline' })
})
