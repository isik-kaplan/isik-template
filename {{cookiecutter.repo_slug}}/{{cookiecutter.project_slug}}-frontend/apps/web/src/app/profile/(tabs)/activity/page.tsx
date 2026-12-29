import { ActivityLog } from '@/components/app-auth/ActivityLog'
import type { Asked } from '@/components/app/Filters/filterSpec'

import { requireSession } from '@/lib/getSession'

export default async function ProfileActivityPage({ searchParams }: { searchParams: Promise<Asked> }) {
  const { user } = await requireSession()
  return ActivityLog({ userId: user.id, asked: await searchParams })
}
