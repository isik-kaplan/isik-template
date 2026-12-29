import ProfileActivityPage from '@/app/profile/(tabs)/activity/page'

import { expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ requireSession: async () => ({ user: { id: 'u1' } }) }))
const ActivityLog = vi.fn((_props: object) => 'the log')
vi.mock('@/components/app-auth/ActivityLog', () => ({ ActivityLog: (props: object) => ActivityLog(props) }))

it("is the visitor's own log, narrowed by the address bar", async () => {
  expect(await ProfileActivityPage({ searchParams: Promise.resolve({ part: 'email' }) })).toBe('the log')
  expect(ActivityLog).toHaveBeenCalledExactlyOnceWith({ userId: 'u1', asked: { part: 'email' } })
})
