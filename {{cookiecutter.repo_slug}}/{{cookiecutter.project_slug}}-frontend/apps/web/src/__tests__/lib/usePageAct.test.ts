import { usePageAct } from '@/lib/usePageAct'

import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const FAILED = 'It failed.'
type Options = Partial<Parameters<typeof usePageAct<string, { data?: unknown; response: Response }>>[2]>

/** Runs an act the server answers with `status`. */
async function answered(status: number, options: Options = {}) {
  const response = new Response('{}', { status })
  const call = async () => (status < 400 ? { data: { id: 'n1' }, response } : { error: {}, response })
  const { result } = renderHook(() => usePageAct('things:do', call, { said: () => ({ failed: FAILED }), ...options }))
  await act(() => result.current.run('t1'))
}

describe('usePageAct', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads the page again once done, unless told to keep it', async () => {
    const onDone = vi.fn()
    await answered(200, { onDone })
    expect(onDone).toHaveBeenCalledWith({ id: 'n1' }, 't1')
    expect(router.refresh).toHaveBeenCalledOnce()

    onDone.mockReturnValue(false)
    await answered(200, { onDone, next: () => '/things' })
    expect(router.refresh).toHaveBeenCalledOnce()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('leads on to the next page, or to another site', async () => {
    await answered(200, { next: (asked) => `/things/${asked}` })
    expect(router.push).toHaveBeenCalledWith('/things/t1')
    expect(router.refresh).not.toHaveBeenCalled()

    const { location } = window
    Object.defineProperty(window, 'location', { value: { href: '', origin: location.origin }, writable: true })
    await answered(200, { next: () => 'https://elsewhere.test/' })
    expect(window.location.href).toBe('https://elsewhere.test/')
    Object.defineProperty(window, 'location', { value: location, writable: true })
    expect(router.push).toHaveBeenCalledOnce()
  })

  it('says what is said of a refusal, reads the page again where nothing is, and otherwise that it failed', async () => {
    const said = () => ({ failed: FAILED, refused: { 409: 'It is taken.', 404: '' } })
    await answered(409, { said })
    expect(vi.mocked(toast.error).mock.calls).toEqual([['It is taken.']])
    expect(router.refresh).not.toHaveBeenCalled()

    await answered(404, { said })
    expect(toast.error).toHaveBeenCalledOnce()
    expect(router.refresh).toHaveBeenCalledOnce()

    await answered(500, { said })
    await answered(500)
    expect(vi.mocked(toast.error).mock.calls.slice(1)).toEqual([[FAILED], [FAILED]])
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('says a row was changed since, in its own words where it has some, and reads the page again', async () => {
    const onStale = vi.fn()
    await answered(412, { onStale, said: () => ({ failed: FAILED, changed: 'Look again.' }) })
    expect(vi.mocked(toast.error).mock.calls).toEqual([['Look again.']])
    expect(onStale).toHaveBeenCalledOnce()
    expect(router.refresh).toHaveBeenCalledOnce()

    await answered(412)
    expect(vi.mocked(toast.error).mock.lastCall).not.toEqual([FAILED])
    expect(router.refresh).toHaveBeenCalledTimes(2)
  })
})
