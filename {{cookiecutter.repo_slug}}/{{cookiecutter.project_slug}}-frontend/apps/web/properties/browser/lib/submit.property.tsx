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
  test.prop([outcome, fc.string({ minLength: 1 }), fc.constantFrom(undefined, true, false)], {
    examples: [
      [{ kind: 'thrown', error: new TypeError('offline') }, 'No.', true],
      [{ kind: 'thrown', error: new TypeError('offline') }, 'No.', false],
      [{ kind: 'thrown', error: new TypeError('offline') }, 'No.', undefined],
    ],
  })(
    'says it failed, whatever the call threw, unless something was done about it, and still throws a write with no etag',
    async (drawn, failure, handled) => {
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
        went = await result.current
          .submit(call, { failure, unanswered: handled === undefined ? undefined : async () => handled })
          .catch((error: unknown) => (thrown = error))
      })

      if (drawn.kind === 'unversioned') {
        expect(thrown).toBeInstanceOf(PreconditionRequiredError)
        return
      }
      const isDealtWith = drawn.kind === 'thrown' && handled === true
      expect(went).toBe(isDealtWith || (drawn.kind === 'answered' && drawn.status === 200))
      if (isDealtWith) expect(toast.error).not.toHaveBeenCalled()
      else if (drawn.kind === 'thrown') expect(toast.error).toHaveBeenCalledWith(failure)
      expect(result.current.isSubmitting).toBe(false)
    }
  )
})
