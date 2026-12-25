import DocsLayout from '@/app/docs/layout'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))

describe('DocsLayout', () => {
  it('puts the page in the middle with a way home below it', async () => {
    render(await DocsLayout({ children: <p>document</p> }))

    expect(screen.getByRole('main').textContent).toContain('document')
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/')
  })
})
