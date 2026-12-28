import ProfileNotificationsPage from '@/app/profile/(tabs)/notifications/page'

import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/components/app-auth/Inbox', () => ({
  Inbox: async ({ asked }: { asked: object }) => <p>asked {JSON.stringify(asked)}</p>,
}))

it('shows the inbox as the address asks for it', async () => {
  render(await ProfileNotificationsPage({ searchParams: Promise.resolve({ unread: 'true', page: '2' }) }))

  expect(screen.getByText('asked {"unread":"true","page":"2"}')).toBeTruthy()
})
