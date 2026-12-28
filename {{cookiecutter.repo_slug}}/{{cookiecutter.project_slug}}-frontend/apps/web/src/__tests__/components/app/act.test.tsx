import { act } from '@/components/app/act'
import { Button } from '@/components/base/button'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const call = vi.fn(async () => ({ data: {}, response: new Response('{}', { status: 200 }) }))
const plain = { name: 'things:do', call, words: () => ({ label: 'Do it', failed: 'No.' }) }
const asking = { ...plain, words: () => ({ ...plain.words(), ask: { title: 'Sure?', hint: 'It is done at once.' } }) }

const button = () => screen.getByRole('button', { name: 'Do it' }) as HTMLButtonElement
/** How a button of this look is drawn. */
function looking(variant: React.ComponentProps<typeof Button>['variant'], size?: 'sm') {
  const { container, unmount } = render(<Button variant={variant} size={size} />)
  const { className } = container.querySelector('button')!
  unmount()
  return className
}

describe('an act', () => {
  beforeEach(() => vi.clearAllMocks())

  it('is an outlined button unless it says otherwise', () => {
    const [outline, destructive] = [looking('outline', 'sm'), looking('destructive', 'sm')]
    const Act = act(plain)
    const { unmount } = render(<Act />)
    expect(button().className).toBe(outline)
    unmount()

    const Loud = act({ ...plain, variant: 'destructive' })
    render(<Loud />)
    expect(button().className).toBe(destructive)
  })

  it.each([
    ['default', false],
    ['destructive', true],
  ] as const)('confirms with a %s button when destructive is %s', async (variant, destructive) => {
    const look = looking(variant)
    const Act = act({ ...asking, destructive })
    render(<Act />)
    await userEvent.click(button())
    expect(screen.getByRole('dialog').textContent).toContain('It is done at once.')
    expect(button().className).toBe(look)
  })

  it.each([
    ['stays held until the page it leads to is there', true],
    ['is there to be pressed again', false],
  ])('%s when leaves is %s', async (_, leaves) => {
    const Act = act({ ...plain, leaves })
    render(<Act />)
    await userEvent.click(button())
    expect(call).toHaveBeenCalledOnce()
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(button().disabled).toBe(leaves)
  })

  it('has to have a name, which it is found by on the way back from a proof', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Act = act({ ...plain, name: '' })
    expect(() => render(<Act />)).toThrow('An act needs a name of its own')
  })
})
