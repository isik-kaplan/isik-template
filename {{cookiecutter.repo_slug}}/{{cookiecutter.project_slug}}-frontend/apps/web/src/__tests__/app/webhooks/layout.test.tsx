import type React from 'react'

import WebhooksLayout from '@/app/webhooks/layout'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/app-auth/ProfileShell', () => ({
  ProfileShell: ({ children }: { children: React.ReactNode }) => <div data-testid="profile-shell">{children}</div>,
}))
const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ requireSession: () => requireSession() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/sessionChannel', () => ({ LOGIN_PATH: '/auth/login', onSessionCleared: () => () => {} }))

describe('WebhooksLayout', () => {
  it('requires a session before rendering its children', async () => {
    render(await WebhooksLayout({ children: <p>content</p> }))

    expect(requireSession).toHaveBeenCalledOnce()
    // Inside the profile's shell, with its sidebar.
    expect(screen.getByTestId('profile-shell').textContent).toBe('content')
  })
})
