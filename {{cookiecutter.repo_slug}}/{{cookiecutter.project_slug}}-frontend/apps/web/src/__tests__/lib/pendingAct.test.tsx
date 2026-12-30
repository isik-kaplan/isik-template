import { useState } from 'react'

import {
  PENDING_ACT_LIFETIME_MS,
  hasPendingAct,
  proveFor,
  proveHere,
  requireArmedAct,
  takePendingAct,
  useResumableAct,
  useResumableForm,
} from '@/lib/pendingAct'

import { act, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A page that ends a session, as SessionsList does: `ended` stands for the API call the proof is for.
const ended = vi.fn()
let proveUrl = ''
function EndButton() {
  const end = useResumableAct('sessions:end', async (ids: number[]) => {
    ended(ids)
    // The backend's refusal, as autoLogoutFetch meets it: off to prove, while the act is armed.
    if (ended.mock.calls.length === 1) proveUrl = proveHere()
  })
  return (
    <button type="button" onClick={() => end([7])}>
      end
    </button>
  )
}

const resumeToken = () => new URL(decodeURIComponent(proveUrl.split('next=')[1]), 'http://x').searchParams.get('resume')

describe('a resumable act', () => {
  beforeEach(() => {
    ended.mockReset()
    sessionStorage.clear()
    proveUrl = ''
    window.history.replaceState(null, '', '/profile/sessions')
  })
  afterEach(() => vi.useRealTimers())

  it('sends the person to prove it is them, carrying the act, and runs it once on their return', async () => {
    const { getByText, unmount } = render(<EndButton />)
    getByText('end').click()
    await waitFor(() => expect(proveUrl).toMatch(/^\/auth\/prove\?next=/))
    expect(decodeURIComponent(proveUrl)).toContain('/profile/sessions?resume=')
    unmount()

    // Back from the prove page: the same act, the same sessions, without a second click.
    window.history.replaceState(null, '', `/profile/sessions?resume=${resumeToken()}`)
    const back = render(<EndButton />)
    await waitFor(() => expect(ended).toHaveBeenCalledTimes(2))
    expect(ended.mock.calls[1]).toEqual([[7]])
    expect(window.location.search).toBe('')
    back.unmount()

    // Reloaded, or opened again: nothing left to replay.
    render(<EndButton />)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(ended).toHaveBeenCalledTimes(2)
  })

  it('replays nothing after the act has gone stale', () => {
    vi.useFakeTimers()
    window.history.replaceState(null, '', '/profile/sessions')
    sessionStorage.setItem(
      'pending-act',
      JSON.stringify({ token: 't', name: 'sessions:end', args: [1], path: '/profile/sessions', at: Date.now() })
    )
    vi.advanceTimersByTime(PENDING_ACT_LIFETIME_MS)
    window.history.replaceState(null, '', '/profile/sessions?resume=t')

    expect(takePendingAct('sessions:end')).toBeNull()
    expect(sessionStorage.getItem('pending-act')).toBeNull()
  })

  it('replays nothing on a page reached any other way, or on another page with the same token', () => {
    const pending = { token: 't', name: 'sessions:end', args: [1], path: '/profile/sessions', at: Date.now() }
    sessionStorage.setItem('pending-act', JSON.stringify(pending))

    // Navigated elsewhere: no token in the address, so the act waits and then expires.
    expect(takePendingAct('sessions:end')).toBeNull()
    expect(sessionStorage.getItem('pending-act')).not.toBeNull()

    // A token that isn't this one, or a path that isn't the act's: dropped, not run.
    window.history.replaceState(null, '', '/profile/sessions?resume=other')
    expect(takePendingAct('sessions:end')).toBeNull()
    sessionStorage.setItem('pending-act', JSON.stringify(pending))
    window.history.replaceState(null, '', '/profile/emails?resume=t')
    expect(takePendingAct('sessions:end')).toBeNull()
    expect(sessionStorage.getItem('pending-act')).toBeNull()
  })

  it("leaves another act's return for that act, on a page with several", () => {
    sessionStorage.setItem(
      'pending-act',
      JSON.stringify({ token: 't', name: 'passkeys:remove', args: 3, path: '/profile/two-factor', at: Date.now() })
    )
    window.history.replaceState(null, '', '/profile/two-factor?resume=t')

    expect(takePendingAct('recovery-codes:regenerate')).toBeNull()
    expect(takePendingAct('passkeys:remove')).toEqual({ args: 3 })
  })

  it('carries nothing when no act is in flight, and stops arming once its act is done', async () => {
    expect(proveHere()).toBe(`/auth/prove?next=${encodeURIComponent('/profile/sessions')}`)
    ended.mockImplementation(() => undefined)
    proveUrl = 'set'
    const { getByText } = render(<EndButton />)
    getByText('end').click()
    await waitFor(() => expect(ended).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(proveHere()).toBe(`/auth/prove?next=${encodeURIComponent('/profile/sessions')}`)
  })

  it('keeps the newest of two acts armed when the one before it ends first', async () => {
    let end!: () => void
    const slow = renderHook(() => useResumableAct('a:slow', () => new Promise<void>((resolve) => (end = resolve))))
    const next = renderHook(() => useResumableAct('a:next', () => new Promise(() => undefined)))
    const first = slow.result.current(1)
    void next.result.current(2)
    end()
    await first

    expect(() => requireArmedAct('GET /x/')).not.toThrow()
    proveHere()
    expect(JSON.parse(sessionStorage.getItem('pending-act')!)).toMatchObject({ name: 'a:next', args: 2 })
  })

  it('still sends the person to prove it is them where storage is blocked, and resumes nothing after', () => {
    const blocked = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    window.history.replaceState(null, '', '/profile/sessions?resume=t')

    expect(proveHere()).toMatch(/^\/auth\/prove\?next=/)
    expect(takePendingAct('sessions:end')).toBeNull()
    blocked.mockRestore()
  })

  it('still sends the person to prove it is them with an act in flight where storage is blocked', async () => {
    const blocked = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { getByText } = render(<EndButton />)
    getByText('end').click()

    await waitFor(() => expect(proveUrl).toMatch(/^\/auth\/prove\?next=/))
    blocked.mockRestore()
  })

  it("drops another act's return whose token is not this page's, rather than leaving it for that act", () => {
    sessionStorage.setItem(
      'pending-act',
      JSON.stringify({ token: 't', name: 'passkeys:remove', args: 3, path: '/profile/two-factor', at: Date.now() })
    )
    window.history.replaceState(null, '', '/profile/two-factor?resume=other')

    expect(takePendingAct('recovery-codes:regenerate')).toBeNull()
    expect([sessionStorage.getItem('pending-act'), window.location.search]).toEqual([null, ''])
  })

  it('runs the newest closure, and takes the return of the act it is renamed to', async () => {
    const first = vi.fn()
    const second = vi.fn()
    sessionStorage.setItem(
      'pending-act',
      JSON.stringify({ token: 't', name: 'b', args: 2, path: '/profile/sessions', at: Date.now() })
    )
    window.history.replaceState(null, '', '/profile/sessions?resume=t')
    const { result, rerender } = renderHook(({ name, perform }) => useResumableAct(name, perform), {
      initialProps: { name: 'a', perform: first },
    })

    rerender({ name: 'b', perform: second })
    await waitFor(() => expect(second).toHaveBeenCalledExactlyOnceWith(2))
    await result.current(5)

    expect(second).toHaveBeenLastCalledWith(5)
    expect(first).not.toHaveBeenCalled()
  })

  it('makes its own token on a plain-http page, which has no crypto.randomUUID', () => {
    vi.stubGlobal('crypto', { ...crypto, randomUUID: undefined })
    const { getByText } = render(<EndButton />)
    getByText('end').click()

    return waitFor(() => expect(resumeToken()).toMatch(/^\d+-/)).finally(() => vi.unstubAllGlobals())
  })

  it('reads an address with no origin as one with no act waiting', () => {
    const location = vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, href: '' })

    expect(takePendingAct('sessions:end')).toBeNull()
    location.mockRestore()
  })
})

const pendingFor = (name: string, args: unknown, path = '/profile/sessions') => {
  sessionStorage.setItem('pending-act', JSON.stringify({ token: 't', name, args, path, at: Date.now() }))
  window.history.replaceState(null, '', `${path}?resume=t`)
}

describe('proveFor', () => {
  it('carries an act refused elsewhere, back to this page without what its address said of the refusal', () => {
    window.history.replaceState(null, '', '/profile/connections?error=reauthentication_required')
    proveUrl = proveFor('connections:connect', 'google')
    const back = new URL(decodeURIComponent(proveUrl.split('next=')[1]), 'http://x')
    expect([...back.searchParams.keys()]).toEqual(['resume'])
    window.history.replaceState(null, '', `${back.pathname}${back.search}`)
    expect(takePendingAct('connections:connect')).toEqual({ args: 'google' })
  })
})

describe('requireArmedAct', () => {
  it('refuses outside a resumable act and passes inside one', async () => {
    expect(() => requireArmedAct('POST /v0/x/')).toThrow(
      "POST /v0/x/ may need a fresh proof of who's acting: send it from useResumableAct, so it runs again once proved."
    )
    const { result } = renderHook(() => useResumableAct('x', () => requireArmedAct('POST /v0/x/')))
    await expect(result.current(undefined)).resolves.toBeUndefined()
    // Disarmed again once it's done.
    expect(() => requireArmedAct('POST /v0/x/')).toThrow()
  })
})

describe('hasPendingAct', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.history.replaceState(null, '', '/profile/tokens')
  })

  it('says whether this page came back for the act named, and leaves it to be taken', () => {
    expect(hasPendingAct('tokens:make')).toBe(false)
    pendingFor('tokens:make', {}, '/profile/tokens')

    expect(hasPendingAct('tokens:make')).toBe(true)
    expect(hasPendingAct('tokens:revoke')).toBe(false)
    expect(takePendingAct('tokens:make')).toEqual({ args: {} })
  })

  it('reads another return, or none stored, as not this one', () => {
    pendingFor('tokens:make', {}, '/profile/tokens')
    window.history.replaceState(null, '', '/profile/tokens?resume=other')
    expect(hasPendingAct('tokens:make')).toBe(false)
    sessionStorage.clear()
    window.history.replaceState(null, '', '/profile/tokens?resume=t')
    expect(hasPendingAct('tokens:make')).toBe(false)
  })
})

describe('a resumable form', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.history.replaceState(null, '', '/settings')
  })

  function useForm(submit: (state: string) => unknown, options?: { version?: string | null; onChanged?: () => void }) {
    const [formState, setFormState] = useState('')
    const run = useResumableForm('settings:save', { formState, setFormState }, async () => submit(formState), options)
    return { formState, setFormState, run }
  }

  it('carries its state and version while submitting, armed', async () => {
    let carried: string | null = null
    const { result } = renderHook(() =>
      useForm(
        () => {
          requireArmedAct('PATCH /v0/settings/')
          carried = proveHere()
        },
        { version: '"4"' }
      )
    )
    act(() => result.current.setFormState('typed'))
    await act(() => result.current.run())

    expect(carried).toMatch(/^\/auth\/prove\?next=/)
    expect(JSON.parse(sessionStorage.getItem('pending-act')!).args).toEqual({ state: 'typed', version: '"4"' })
  })

  it('puts the state back on return and submits it, once, as the form holds it then', async () => {
    const submit = vi.fn()
    pendingFor('settings:save', { state: 'typed', version: null }, '/settings')
    const { result } = renderHook(() => useForm(submit))

    await waitFor(() => expect(submit).toHaveBeenCalledExactlyOnceWith('typed'))
    expect(result.current.formState).toBe('typed')
  })

  it('puts the state back but saves nothing when what it was asked against changed meanwhile', async () => {
    const submit = vi.fn()
    const onChanged = vi.fn()
    pendingFor('settings:save', { state: 'typed', version: '"4"' }, '/settings')
    const { result } = renderHook(() => useForm(submit, { version: '"5"', onChanged }))

    await waitFor(() => expect(result.current.formState).toBe('typed'))
    expect(onChanged).toHaveBeenCalledOnce()
    expect(submit).not.toHaveBeenCalled()
  })

  it('looks again for what came back when it is named another act', async () => {
    const submit = vi.fn()
    pendingFor('settings:other', { state: 'typed', version: null }, '/settings')
    const { result, rerender } = renderHook(
      ({ name }) => {
        const [formState, setFormState] = useState('')
        useResumableForm(name, { formState, setFormState }, async () => submit(formState))
        return formState
      },
      { initialProps: { name: 'settings:save' } }
    )

    rerender({ name: 'settings:other' })
    await waitFor(() => expect(submit).toHaveBeenCalledExactlyOnceWith('typed'))
    expect(result.current).toBe('typed')
  })

  it('leaves a form alone when nothing came back for it, and needs no onChanged', async () => {
    const submit = vi.fn()
    const { result } = renderHook(() => useForm(submit))
    pendingFor('other:act', { state: 'x', version: '"9"' }, '/settings')
    const { result: changedWithoutListener } = renderHook(() => {
      const [formState, setFormState] = useState('')
      useResumableForm('other:act', { formState, setFormState }, submit, { version: '"1"' })
      return formState
    })

    await waitFor(() => expect(changedWithoutListener.current).toBe('x'))
    expect(result.current.formState).toBe('')
    expect(submit).not.toHaveBeenCalled()
  })
})
