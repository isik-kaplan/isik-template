import ProfileNotificationSettingsPage from '@/app/profile/(tabs)/notification-settings/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const notificationKinds = vi.fn()
const webPushKey = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ notificationKinds, webPushKey }) }))
vi.mock('@/components/app-auth/BrowserPushPanel', () => ({
  BrowserPushPanel: ({ pushKey }: { pushKey: string | null }) => <p>push key: {String(pushKey)}</p>,
}))
vi.mock('@/components/app-auth/NotificationSettings', () => ({
  NotificationSettings: ({ initialKinds }: { initialKinds: { kind: string }[] }) => (
    <p>
      {initialKinds.length} kinds: {initialKinds.map((kind) => kind.kind).join(',')}
    </p>
  ),
}))

describe('ProfileNotificationSettingsPage', () => {
  it('shows every kind and what they get of each, then this browser', async () => {
    notificationKinds.mockResolvedValue({ data: [{ kind: 'account_changed' }] })
    webPushKey.mockResolvedValue({ data: { vapid_public_key: 'BKey' } })

    render(await ProfileNotificationSettingsPage())

    expect(screen.getByText('1 kinds: account_changed')).toBeTruthy()
    expect(screen.getByText('push key: BKey')).toBeTruthy()
  })

  it('still renders when nothing could be read', async () => {
    notificationKinds.mockResolvedValue({ data: undefined })
    webPushKey.mockResolvedValue({ data: undefined })

    render(await ProfileNotificationSettingsPage())

    expect(screen.getByText('0 kinds:')).toBeTruthy()
    expect(screen.getByText('push key: null')).toBeTruthy()
  })
})
