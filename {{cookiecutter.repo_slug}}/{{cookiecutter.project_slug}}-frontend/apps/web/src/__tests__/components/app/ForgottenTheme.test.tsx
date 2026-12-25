import { ForgottenTheme } from '@/components/app/ForgottenTheme'
import { ThemeToggle } from '@/components/app/ThemeToggle'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from 'next-themes'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Another tab's change, as the browser tells this one.
const elsewhere = (key: string, newValue: string | null) =>
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key, newValue })))

describe('ForgottenTheme', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: () => {}, removeListener: () => {} }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  it('stores no default for a theme forgotten in another tab, and still follows one picked there', async () => {
    render(
      <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem>
        <ForgottenTheme />
        <ThemeToggle />
      </ThemeProvider>
    )
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    window.localStorage.removeItem('theme')
    elsewhere('theme', null)
    expect(window.localStorage.getItem('theme')).toBeNull()
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeTruthy()

    elsewhere('theme', 'light')
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy()
  })

  it("leaves another key's deletion to whoever listens, and everything once it is gone", () => {
    const { unmount } = render(<ForgottenTheme />)
    const heard = vi.fn()
    window.addEventListener('storage', heard)
    elsewhere('theme', null)
    expect(heard).not.toHaveBeenCalled()
    elsewhere('storage-off', null)
    expect(heard).toHaveBeenCalledOnce()

    unmount()
    elsewhere('theme', null)
    expect(heard).toHaveBeenCalledTimes(2)
    window.removeEventListener('storage', heard)
  })
})
