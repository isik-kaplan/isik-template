import { useAPISubmit } from '@/lib/submit'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { PreconditionRequiredError } from '@isikk/core/hooks'
import { act, renderHook } from '@testing-library/react'
import fc from 'fast-check'
import { toast } from 'sonner'
import { describe, expect, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// What a call may do: answer, throw anything at all, or come back as a write sent without its etag.
const outcome = fc.oneof(
  fc.record({ kind: fc.constant('answered' as const), status: fc.constantFrom(200, 400, 403, 409, 503) }),
  fc.record({ kind: fc.constant('thrown' as const), error: fc.anything() }),
  fc.constant({ kind: 'unversioned' as const })
)

describe('a submit', () => {
  test.prop([outcome, fc.string({ minLength: 1 })])(
    'says it failed, whatever the call threw, and still throws a write sent without its etag',
    async (drawn, failure) => {
      freshDom()
      vi.mocked(toast.error).mockClear()
      const { result } = renderHook(() => useAPISubmit())
      const call = async () => {
        if (drawn.kind === 'thrown') throw drawn.error
        const status = drawn.kind === 'unversioned' ? 428 : drawn.status
        return status === 200
          ? { data: {}, response: new Response(null, { status }) }
          : { error: {}, response: new Response(null, { status }) }
      }

      let went: unknown
      let thrown: unknown
      await act(async () => {
        went = await result.current.submit(call, { failure }).catch((error: unknown) => (thrown = error))
      })

      if (drawn.kind === 'unversioned') {
        expect(thrown).toBeInstanceOf(PreconditionRequiredError)
        return
      }
      expect(went).toBe(drawn.kind === 'answered' && drawn.status === 200)
      if (drawn.kind === 'thrown') expect(toast.error).toHaveBeenCalledWith(failure)
      expect(result.current.isSubmitting).toBe(false)
    }
  )
})
