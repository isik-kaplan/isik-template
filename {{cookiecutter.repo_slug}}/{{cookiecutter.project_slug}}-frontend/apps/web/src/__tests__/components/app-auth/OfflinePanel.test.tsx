import { OfflinePanel } from '@/components/app-auth/OfflinePanel'

import { SessionProvider } from '@/lib/SessionContext'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

const offline = vi.hoisted(() => ({ current: { copy: null as unknown } }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline.current }))

const show = (offline_days?: number) =>
  render(
    <SessionProvider
      session={offline_days ? { user: { id: 'u1', display: 'J', email: 'j@x.test', offline_days } } : null}
    >
      <OfflinePanel />
    </SessionProvider>
  )

it('says what this browser keeps and for how long, and leads to it, only where it keeps something', () => {
  expect(show(30).container.innerHTML).toBe('')
  offline.current = { copy: {} }
  show(30)
  expect(screen.getByRole('region', { name: 'Working offline' }).textContent).toContain('after 30 days without a visit')
  expect(screen.getByRole('link', { name: 'Open the copy' }).getAttribute('href')).toBe('/offline')
  expect(() => show()).not.toThrow()
})
