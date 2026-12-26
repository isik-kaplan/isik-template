import { WaitingChanges } from '@/components/app/WaitingChanges'

import { offlineCopy } from '@/__tests__/support/offline'

import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

const offline = vi.hoisted(() => ({ current: { copy: null as unknown } }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline.current }))

it('counts what waits and what was refused, as a way to it, and is gone with nothing', async () => {
  offline.current = { copy: null }
  const { container, unmount } = render(<WaitingChanges />)
  expect(container.innerHTML).toBe('')
  unmount()

  const { copy, on } = await offlineCopy({ settle: () => ({ status: 400, errors: {} }) })
  offline.current = { copy }
  const shown = render(<WaitingChanges />)
  expect(shown.container.innerHTML).toBe('')
  await act(() => copy.update('profile', 'u1', { first_name: 'Ada' }))
  expect((await screen.findByRole('link', { name: '1 change waiting' })).getAttribute('href')).toBe('/offline')

  on.line = true
  await act(() => copy.sync())
  on.line = false
  await act(() => copy.update('inbox', 'n1', { read_at: 'now' }))
  expect(await screen.findByRole('link', { name: '2 changes waiting' })).toBeTruthy()
  copy.close()
})
