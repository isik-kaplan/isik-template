import { useState } from 'react'

import {
  hasPendingAct,
  proveHere,
  requireArmedAct,
  takePendingAct,
  useResumableAct,
  useResumableForm,
} from '@/lib/pendingAct'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const NAME = fc.stringMatching(/^[a-z]{1,8}:[a-z]{1,8}$/)
const VERSION = fc.option(fc.stringMatching(/^"[0-9]{1,3}"$/), { nil: null })

function cameBackFor(name: string, args: unknown, token = 'proved') {
  sessionStorage.setItem('pending-act', JSON.stringify({ token: 'proved', name, args, path: '/here', at: Date.now() }))
  window.history.replaceState(null, '', `/here?resume=${token}`)
}

function away() {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/here')
}

describe('a request that may need a proof', () => {
  test.prop([NAME, fc.string()])('is sent from inside a resumable act alone', async (name, operation) => {
    freshDom()
    away()
    expect(() => requireArmedAct(operation)).toThrow(`${operation} may need a fresh proof`)
    const { result } = renderHook(() => useResumableAct(name, () => requireArmedAct(operation)))
    await expect(result.current(undefined)).resolves.toBeUndefined()
    expect(() => requireArmedAct(operation)).toThrow()
  })
})

describe('an act waiting on this page', () => {
  test.prop([NAME])('needs a name of its own to be taken by', (waiting) => {
    freshDom()
    cameBackFor(waiting, null)
    expect(() => takePendingAct('')).toThrow('An act needs a name of its own')
    expect(takePendingAct(waiting)).toEqual({ args: null })
    away()
  })

  test.prop([NAME, NAME, fc.boolean(), fc.boolean()])(
    'is this one only when the address and the session both say so, and stays to be taken',
    (name, other, sameToken, stored) => {
      freshDom()
      away()
      if (stored) cameBackFor(other, null, sameToken ? 'proved' : 'elsewhere')
      expect(hasPendingAct(name)).toBe(stored && sameToken && other === name)
      away()
    }
  )
})

describe('a resumable form', () => {
  test.prop([NAME, fc.string(), VERSION, VERSION, fc.boolean()], {
    // The same version, a changed one, and none at all, pinned: each is one draw in many.
    examples: [
      ['a:b', 'typed', '"1"', '"1"', true],
      ['a:b', 'typed', '"1"', '"2"', true],
      ['a:b', 'typed', null, null, false],
    ],
  })(
    'carries its state, and on return submits it as put back, unless what it was asked against changed',
    async (name, typed, asked, now, listening) => {
      freshDom()
      away()
      const submitted = vi.fn()
      const onChanged = vi.fn()
      let carried: unknown = null
      const { result, unmount } = renderHook(() => {
        const [formState, setFormState] = useState('')
        const run = useResumableForm(
          name,
          { formState, setFormState },
          async () => {
            submitted(formState)
            requireArmedAct('PATCH /v0/x/')
            carried = proveHere()
          },
          { version: asked }
        )
        return { setFormState, run }
      })
      act(() => result.current.setFormState(typed))
      await act(() => result.current.run())
      expect(carried).toMatch(/^\/auth\/prove\?next=/)
      expect(JSON.parse(sessionStorage.getItem('pending-act')!).args).toEqual({ state: typed, version: asked })
      unmount()

      // Back, on a page whose version may have moved on since.
      window.history.replaceState(null, '', `/here?resume=${JSON.parse(sessionStorage.getItem('pending-act')!).token}`)
      submitted.mockReset()
      const back = renderHook(() => {
        const [formState, setFormState] = useState('')
        useResumableForm(name, { formState, setFormState }, async () => submitted(formState), {
          version: now,
          ...(listening ? { onChanged } : {}),
        })
        return formState
      })

      await waitFor(() => expect(back.result.current).toBe(typed))
      if (asked === now) await waitFor(() => expect(submitted).toHaveBeenCalledExactlyOnceWith(typed))
      else {
        expect(submitted).not.toHaveBeenCalled()
        expect(onChanged).toHaveBeenCalledTimes(listening ? 1 : 0)
      }
      back.unmount()
      away()
    }
  )
})
