import { useAPISubmit, useAuthAPISubmit } from '@/lib/submit'

import { PreconditionRequiredError } from '@isikk/core/hooks'
import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function refusal(body: unknown) {
  return { error: body, response: new Response(null, { status: 403 }) }
}

describe('the submit hooks', () => {
  it('say a call with no answer at all failed, rather than throwing it where nobody sees it', async () => {
    const { result } = renderHook(() => useAPISubmit())
    let went: boolean | undefined

    await act(async () => {
      went = await result.current.submit(
        async () => {
          throw new TypeError('Failed to fetch')
        },
        { failure: 'Could not save.' }
      )
    })

    expect(went).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('Could not save.')
    expect(result.current.isSubmitting).toBe(false)
  })

  it.each([
    [true, 0],
    [false, 1],
  ])('say nothing failed once something was done about no answer: %s', async (done, said) => {
    vi.mocked(toast.error).mockClear()
    const { result } = renderHook(() => useAPISubmit())
    const unanswered = vi.fn(async () => done)
    let went: boolean | undefined

    await act(async () => {
      went = await result.current.submit(async () => Promise.reject(new TypeError('Failed to fetch')), {
        failure: 'Could not save.',
        unanswered,
      })
    })

    expect(went).toBe(done)
    expect(unanswered).toHaveBeenCalledOnce()
    expect(toast.error).toHaveBeenCalledTimes(said)
  })

  it('still throw a write sent without the etag the server asks for, as that is a mistake in the page', async () => {
    const { result } = renderHook(() => useAPISubmit())

    await act(async () => {
      await expect(
        result.current.submit(async () => ({ error: {}, response: new Response(null, { status: 428 }) }), {
          failure: 'failed',
        })
      ).rejects.toBeInstanceOf(PreconditionRequiredError)
    })
  })

  it('report through the app toast and read a DRF refusal on the main API', async () => {
    const { result } = renderHook(() => useAPISubmit())

    await act(async () => {
      await result.current.submit(async () => refusal({ detail: 'Not yours.' }), { failure: 'failed' })
    })

    expect(toast.error).toHaveBeenCalledWith('Not yours.')
  })

  it("read allauth's refusal on the auth API", async () => {
    const { result } = renderHook(() => useAuthAPISubmit())

    await act(async () => {
      await result.current.submit(async () => refusal({ status: 403, errors: [{ code: 'x', message: 'No.' }] }), {
        failure: 'failed',
      })
    })

    expect(toast.error).toHaveBeenCalledWith('No.')
  })

  it('say how long to wait when the API refused for coming too often, whatever its body', async () => {
    const { result } = renderHook(() => useAPISubmit())

    await act(async () => {
      await result.current.submit(
        async () => ({
          error: { detail: 'Request was throttled. Expected available in 7 seconds.' },
          response: new Response(null, { status: 429, headers: { 'Retry-After': '7' } }),
        }),
        { failure: 'failed' }
      )
    })

    expect(toast.error).toHaveBeenLastCalledWith('Too many requests. Try again in 7 seconds.')
  })

  it("say to wait a moment on allauth's refusal, which never says how long", async () => {
    const { result } = renderHook(() => useAuthAPISubmit())

    await act(async () => {
      await result.current.submit(
        async () => ({ error: { status: 429 }, response: new Response(null, { status: 429 }) }),
        { failure: 'failed' }
      )
    })

    expect(toast.error).toHaveBeenLastCalledWith('Too many requests. Wait a moment, then try again.')
  })

  it("say to wait a moment, in the app's own words, when the API's refusal does not say how long", async () => {
    const { result } = renderHook(() => useAPISubmit())

    await act(async () => {
      await result.current.submit(async () => ({ error: {}, response: new Response(null, { status: 429 }) }), {
        failure: 'failed',
      })
    })

    expect(toast.error).toHaveBeenLastCalledWith('Too many requests. Wait a moment, then try again.')
  })
})
