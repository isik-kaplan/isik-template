import { AgeBanner } from '@/components/app-auth/AgeBanner'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

describe('AgeBanner', () => {
  const assign = vi.fn()

  beforeEach(() => {
    assign.mockClear()
    pathname = '/'
    vi.stubGlobal('location', { ...window.location, assign })
  })

  it('says from when, and where to give it, and sends nobody away yet', () => {
    render(<AgeBanner due="2027-01-15" />)

    expect(screen.getByRole('status').textContent).toBe(
      "From January 15, 2027 you'll need to give your date of birth to use your account.Give it now."
    )
    expect(screen.getByRole('link', { name: 'Give it now.' }).getAttribute('href')).toBe('/auth/age')
    expect(assign).not.toHaveBeenCalled()
  })

  it('stays off the page that asks', () => {
    pathname = '/auth/age'
    render(<AgeBanner due="2027-01-15" />)

    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    ['/', [['/auth/age']]],
    ['/profile/details', [['/auth/age']]],
    ['/auth/age', []],
    ['/docs/legal/privacy-policy', []],
  ])('once it is due, sends them from %s to the question: %o', (at, sent) => {
    pathname = at
    render(<AgeBanner due="now" />)

    expect(assign.mock.calls).toEqual(sent)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('sends them from the next page too', () => {
    pathname = '/docs/x'
    const { rerender } = render(<AgeBanner due="now" />)
    expect(assign).not.toHaveBeenCalled()

    pathname = '/profile'
    rerender(<AgeBanner due="now" />)

    expect(assign).toHaveBeenCalledOnce()
  })
})
