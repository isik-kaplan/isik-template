import type React from 'react'

import ProfileTabsLayout from '@/app/profile/(tabs)/layout'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/app-auth/ProfileShell', () => ({
  ProfileShell: ({ children }: { children: React.ReactNode }) => <div data-testid="profile-shell">{children}</div>,
}))

describe('ProfileTabsLayout', () => {
  it("puts each profile page in the profile's shell", async () => {
    render(await ProfileTabsLayout({ children: <p>content</p> }))

    expect(screen.getByTestId('profile-shell').textContent).toBe('content')
  })
})
