import { LanguageSwitcher } from '@/components/app-auth/LanguageSwitcher'

import { LanguageProvider } from '@/lib/LanguageContext'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// A second language mocked in: the component renders nothing below two.
vi.mock('@/i18n/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/config')>()),
  languages: ['en', 'tr'],
}))

const { changeLanguage } = vi.hoisted(() => ({ changeLanguage: vi.fn() }))
vi.mock('@/i18n/client', () => ({ i18next: { changeLanguage } }))

const updateMe = vi.fn()
vi.mock('@/lib/apiClients', () => ({ createApi: () => ({ updateMe }) }))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.test-project.test' }))

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

function switcher() {
  render(
    <LanguageProvider language="en">
      <LanguageSwitcher />
    </LanguageProvider>
  )
  return screen.getByRole('combobox', { name: 'Language' })
}

describe('LanguageSwitcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the current language by its code, and every configured one by its own name once opened', async () => {
    const trigger = switcher()

    expect(trigger.textContent?.startsWith('en')).toBe(true)
    // Borderless, as the icon buttons beside it in a top bar.
    expect(trigger.className).toContain('border-0')
    await userEvent.click(trigger)

    // Each option names itself in its own language - "Türkçe", not "Turkish".
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Türkçe'])
    expect(screen.getByRole('option', { name: 'English' }).getAttribute('aria-selected')).toBe('true')
  })

  it('saves the new preference and refreshes when a different language is picked', async () => {
    updateMe.mockResolvedValue({})
    await userEvent.click(switcher())

    await userEvent.click(await screen.findByRole('option', { name: 'Türkçe' }))

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(updateMe).toHaveBeenCalledWith(
      { language: 'tr' },
      { 'If-Match': '*', 'Idempotency-Key': expect.any(String) }
    )
    expect(changeLanguage).toHaveBeenCalledWith('tr')
  })

  it('does nothing when the same language is picked again', async () => {
    await userEvent.click(switcher())

    await userEvent.click(await screen.findByRole('option', { name: 'English' }))

    expect(updateMe).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})
