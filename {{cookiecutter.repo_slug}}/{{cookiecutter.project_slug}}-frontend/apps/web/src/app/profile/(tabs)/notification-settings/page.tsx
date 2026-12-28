import { BrowserPushPanel } from '@/components/app-auth/BrowserPushPanel'
import { NotificationSettings } from '@/components/app-auth/NotificationSettings'

import { serverApi } from '@/lib/serverApi'

export default async function ProfileNotificationSettingsPage() {
  // Gating already happened one level up, in profile/layout.tsx.
  const api = await serverApi()
  const [kinds, pushKey] = await Promise.all([api.notificationKinds(), api.webPushKey()])

  return (
    <>
      <NotificationSettings initialKinds={kinds.data ?? []} />
      <BrowserPushPanel pushKey={pushKey.data?.vapid_public_key ?? null} />
    </>
  )
}
