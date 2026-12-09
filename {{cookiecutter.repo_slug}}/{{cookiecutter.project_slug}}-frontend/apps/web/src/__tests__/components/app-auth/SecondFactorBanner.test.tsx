import { SecondFactorBanner } from '@/components/app-auth/SecondFactorBanner'

import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

let pathname = '/profile/two-factor'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

function answering(status: number, body: unknown) {
  const sent = vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  )
  globalThis.fetch = sent as never
  return sent
}

const factor = (fields: object) => ({
  second_factor: { required: true, required_from: null, reason: 'policy', has: false, ...fields },
})

describe('SecondFactorBanner', () => {
  const originalFetch = globalThis.fetch
  const originalLocation = window.location

  afterEach(() => {
    globalThis.fetch = originalFetch
    pathname = '/profile/two-factor'
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it('says from when one is required, and leads to setting it up', async () => {
    answering(200, factor({ required_from: '2027-01-15' }))
    render(<SecondFactorBanner />)

    const banner = await screen.findByRole('status')
    expect(banner.textContent).toContain(
      'Two-factor authentication will be required for your account from January 15, 2027.'
    )
    expect(screen.getByRole('link', { name: 'Set it up now.' }).getAttribute('href')).toBe('/profile/two-factor')
  })

  it.each([
    ['none is required', factor({ required: false, reason: null })],
    ['they have one', factor({ required_from: '2027-01-15', has: true })],
    ['the day has come', factor({})],
  ])('says nothing when %s', async (_, body) => {
    const sent = answering(200, body)
    render(<SecondFactorBanner />)

    await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says nothing when nobody can say who they are', async () => {
    const sent = answering(503, {})
    render(<SecondFactorBanner />)

    await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('stops saying it on a page where nobody can say who they are', async () => {
    answering(200, factor({ required_from: '2027-01-15' }))
    const { rerender } = render(<SecondFactorBanner />)
    await screen.findByRole('status')

    const sent = answering(503, {})
    pathname = '/profile/details'
    rerender(<SecondFactorBanner />)

    await vi.waitFor(() => expect(sent).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it.each([
    ['/', true],
    ['/profile/details', true],
    ['/profile/two-factor', false],
    ['/auth/login', false],
    ['/docs/legal/terms-of-service', false],
  ])('once it is required, on %s sends them to set one up: %s', async (at, sent) => {
    const assign = vi.fn()
    // The API client still reads where it is from.
    const { href, origin, protocol, host, hostname, port } = originalLocation
    const stand = { href, origin, protocol, host, hostname, port, pathname: at, assign }
    Object.defineProperty(window, 'location', { value: stand, writable: true })
    pathname = at
    const fetched = answering(200, factor({}))
    render(<SecondFactorBanner />)

    await vi.waitFor(() => expect(fetched).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(assign.mock.calls).toEqual(sent ? [['/profile/two-factor']] : []))
  })

  it('leaves somebody it is not yet required of where they are, on any page', async () => {
    const assign = vi.fn()
    const { href, origin, protocol, host, hostname, port } = originalLocation
    const stand = { href, origin, protocol, host, hostname, port, pathname: '/profile/details', assign }
    Object.defineProperty(window, 'location', { value: stand, writable: true })
    pathname = '/profile/details'
    answering(200, factor({ required_from: '2027-01-15' }))
    render(<SecondFactorBanner />)

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })

  it('asks again on every page it is carried to', async () => {
    const fetched = answering(200, factor({ required: false, reason: null }))
    const { rerender } = render(<SecondFactorBanner />)
    await vi.waitFor(() => expect(fetched).toHaveBeenCalledOnce())

    pathname = '/profile/details'
    rerender(<SecondFactorBanner />)

    await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(2))
  })
})
