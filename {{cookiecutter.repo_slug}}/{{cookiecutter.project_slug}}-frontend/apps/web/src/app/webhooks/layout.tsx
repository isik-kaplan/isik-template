import type React from 'react'

import { ProfileShell } from '@/components/app-auth/ProfileShell'
import { SessionWatcher } from '@/components/app/SessionWatcher'

import { requireSession } from '@/lib/getSession'

export default async function WebhooksLayout({ children }: { children: React.ReactNode }) {
  await requireSession()
  return (
    <>
      <SessionWatcher />
      <ProfileShell>{children}</ProfileShell>
    </>
  )
}
