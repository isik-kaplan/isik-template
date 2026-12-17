import { BrowserPushPanel } from '@/components/app-auth/BrowserPushPanel'
import { NotificationsList } from '@/components/app-auth/NotificationsList'

import { serverApi } from '@/lib/serverApi'

export default async function ProfileNotificationsPage() {
  // Gating already happened one level up, in profile/layout.tsx.
  const api = await serverApi()
  const [items, kinds, pushKey] = await Promise.all([api.notifications(), api.notificationKinds(), api.webPushKey()])

  return (
    <>
      <NotificationsList initialItems={items.data?.results ?? []} initialKinds={kinds.data ?? []} />
      <BrowserPushPanel pushKey={pushKey.data?.vapid_public_key ?? null} />
    </>
  )
}
