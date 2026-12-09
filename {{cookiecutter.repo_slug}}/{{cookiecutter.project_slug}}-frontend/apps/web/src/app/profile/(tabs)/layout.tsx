import type React from 'react'

import { ProfileShell } from '@/components/app-auth/ProfileShell'

export default async function ProfileTabsLayout({ children }: { children: React.ReactNode }) {
  return <ProfileShell>{children}</ProfileShell>
}
