import { PENDING_ACT_LIFETIME_MS, proveHere, takePendingAct, useResumableAct } from '@/lib/pendingAct'

import { render, renderHook, waitFor } from '@testing-library/react'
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
