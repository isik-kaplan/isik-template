import StoragePage, { generateMetadata } from '@/app/docs/storage/page'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))

describe('StoragePage', () => {
  it('lists what the site stores under its own heading, with a way home', async () => {
    render(await StoragePage())

    expect(screen.getByRole('heading', { level: 1, name: 'Cookies and storage' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Cookies and storage' }).id).toBe('cookies')
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/')
  })

  it('is titled for the browser tab', async () => {
    expect(await generateMetadata()).toEqual({ title: 'Cookies and storage' })
  })
})
