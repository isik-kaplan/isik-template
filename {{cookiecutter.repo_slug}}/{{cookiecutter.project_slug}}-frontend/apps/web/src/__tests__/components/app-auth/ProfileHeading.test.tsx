import { ProfileHeading } from '@/components/app-auth/ProfileHeading'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const pathname = vi.hoisted(() => ({ current: '/profile/tokens' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))

const SECTIONS = [
  { href: '/profile/tokens', label: 'Tokens' },
  { href: '/webhooks', label: 'Webhooks' },
]

describe('ProfileHeading', () => {
  it.each([
    ['/profile/tokens', 'Tokens'],
    ['/profile/tokens/new', 'Tokens'],
  ])('heads %s with its section', (path, heading) => {
    pathname.current = path
    render(<ProfileHeading sections={SECTIONS} />)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(heading)
  })

  it.each(['/webhooks', '/profile/tokens-old', '/elsewhere'])(
    'leaves %s to title itself, or untitled off every section',
    (path) => {
      pathname.current = path
      const { container } = render(<ProfileHeading sections={SECTIONS} />)

      expect(container.innerHTML).toBe('')
    }
  )
})
