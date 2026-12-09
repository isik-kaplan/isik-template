import type React from 'react'

import ApplicationsLayout from '@/app/applications/layout'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ OAUTH_PROVIDER: { MODE: 'approval' }, WEBHOOKS: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))
vi.mock('@/components/app-auth/ProfileShell', () => ({
  ProfileShell: ({ children }: { children: React.ReactNode }) => <div data-testid="profile-shell">{children}</div>,
}))
const requireSession = vi.fn()
vi.mock('@/lib/getSession', () => ({ requireSession: () => requireSession() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/sessionChannel', () => ({ LOGIN_PATH: '/auth/login', onSessionCleared: () => () => {} }))

describe('ApplicationsLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    CONFIG.OAUTH_PROVIDER.MODE = 'approval'
  })

  it('requires a session before rendering its children', async () => {
    render(await ApplicationsLayout({ children: <p>content</p> }))

    expect(requireSession).toHaveBeenCalledOnce()
    // Inside the profile's shell, with its sidebar.
    expect(screen.getByTestId('profile-shell').textContent).toBe('content')
  })

  it('is not found while there are no applications here', async () => {
    CONFIG.OAUTH_PROVIDER.MODE = 'off'

    await expect(ApplicationsLayout({ children: <p>content</p> })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireSession).not.toHaveBeenCalled()
  })
})
