import { buttonVariants } from '@/components/base/button'

import NotFound from '@/app/not-found'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }))
const address = vi.hoisted(() => ({ current: '/gone?from=mail' as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(address.current === null ? {} : { 'x-page-path': address.current }),
}))
vi.mock('@/components/app/PaintedTree', () => ({
  PaintedTree: ({ seed, width, height }: { seed?: string; width: number; height: number }) => (
    <p data-testid="tree">{`${seed} ${width}x${height}`}</p>
  ),
}))

describe('NotFound', () => {
  it('says so, leads back, and grows the tree of the address', async () => {
    render(await NotFound())

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
    expect(screen.getByText('The address may be mistyped, or the page has moved.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back home' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Back home' }).className).toBe(buttonVariants({ size: 'lg' }))
    expect(screen.getByRole('button', { name: 'Go back' })).toBeTruthy()
    expect(screen.getByTestId('tree').textContent).toBe('/gone?from=mail 630x720')
  })

  it('grows one for no address too', async () => {
    address.current = null
    render(await NotFound())
    expect(screen.getByTestId('tree').textContent).toBe('undefined 630x720')
  })
})
