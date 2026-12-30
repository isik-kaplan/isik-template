import { ActivityHeader } from '@/components/app-auth/ActivityHeader'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

let search = ''
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/profile/activity',
  useSearchParams: () => new URLSearchParams(search),
}))

const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('ActivityHeader', () => {
  it('names the page, leads to the sessions, and narrows the log', async () => {
    render(<ActivityHeader userId="u1" filters={[{ label: 'Emails', count: 4, holds: { part: 'email' } }]} />)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Activity log')
    expect(screen.getByText('What happened to your account, newest first.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Something not you?' }).getAttribute('href')).toBe('/profile/sessions')
    await userEvent.click(screen.getByRole('button', { name: 'Emails 4' }))
    expect(push).toHaveBeenCalledWith('/profile/activity?part=email')
  })

  it("marks the days of the reader's own time zone that have something", async () => {
    const fetched = vi.fn(async (_request: Request) => Response.json({ days: [] }))
    globalThis.fetch = fetched as never
    render(<ActivityHeader userId="u1" filters={[]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Any day' }))

    const [request] = fetched.mock.calls[0]
    expect(request.url).toMatch(/\/v0\/users\/u1\/history\/days\/\?month=\d{4}-\d\d-01$/)
    expect(request.headers.get('X-Time-Zone')).toBeTruthy()
  })
})
