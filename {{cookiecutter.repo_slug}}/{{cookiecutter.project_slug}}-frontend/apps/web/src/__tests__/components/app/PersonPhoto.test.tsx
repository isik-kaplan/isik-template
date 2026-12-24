import { PersonPhoto } from '@/components/app/PersonPhoto'

import { ResolvingImage } from '../../support/resolvingImage'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const PHOTO = 'http://api.example.test/v0/users/u1/photo/?v=p1'

describe('PersonPhoto', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the photo at the size asked, and keeps it from a reader who hears the name beside it', async () => {
    vi.stubGlobal('Image', ResolvingImage)
    const { container } = render(<PersonPhoto name="Jane Doe" photo={PHOTO} size="lg" />)

    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe(PHOTO))
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('')
    const avatar = container.querySelector('[data-slot="avatar"]')
    expect([avatar?.getAttribute('data-size'), avatar?.getAttribute('aria-hidden')]).toEqual(['lg', 'true'])
  })

  it('shows their initials until it loads', () => {
    render(<PersonPhoto name="Jane Doe" photo={PHOTO} size="sm" />)

    expect(screen.getByText('JD')).toBeTruthy()
  })

  it('shows nothing for somebody without one', () => {
    const { container } = render(<PersonPhoto name="Jane Doe" size="sm" />)

    expect(container.innerHTML).toBe('')
  })
})
