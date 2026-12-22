import { notFound } from 'next/navigation'

import type React from 'react'

import { ProfileShell } from '@/components/app-auth/ProfileShell'
import { SessionWatcher } from '@/components/app/SessionWatcher'

import { applicationsAreOn } from '@/lib/access'
import { requireSession } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'

export default async function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  await requireSession()
  if (!applicationsAreOn((await (await serverApi()).me()).data)) notFound()
  return (
    <>
      <SessionWatcher />
      <ProfileShell>{children}</ProfileShell>
    </>
  )
}
