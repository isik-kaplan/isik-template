import { SurfaceSync } from '@/components/app/SurfaceSync'

import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pathname = vi.hoisted(() => ({ current: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))

const surface = () => document.documentElement.dataset.surface

describe('SurfaceSync', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.surface
  })

  it("dresses the page in the admin's look inside the profile's shell, and takes it off outside", () => {
    pathname.current = '/profile/details'
    const { rerender } = render(<SurfaceSync admin={false} />)
    expect(surface()).toBe('admin')

    pathname.current = '/'
    rerender(<SurfaceSync admin={false} />)
    expect(surface()).toBeUndefined()

    pathname.current = '/docs/storage'
    rerender(<SurfaceSync admin={false} />)
    expect(surface()).toBe('admin')
  })

  it('keeps the look on the admin host wherever the path goes', () => {
    pathname.current = '/'
    render(<SurfaceSync admin />)

    expect(surface()).toBe('admin')
  })
})
