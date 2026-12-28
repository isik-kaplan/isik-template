import { Inbox } from '@/components/app-auth/Inbox'
import type { Asked } from '@/components/app/Filters/filterSpec'

export default async function ProfileNotificationsPage({ searchParams }: { searchParams: Promise<Asked> }) {
  // Gating already happened one level up, in profile/layout.tsx.
  return Inbox({ asked: await searchParams })
}
