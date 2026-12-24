import { DataExport, LOOK_AGAIN_MS } from '@/components/app-auth/DataExport'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

type Standing = ApiType<'OwnDataExports'>
type Export = ApiType<'DataExport'>
const NOTHING: Standing = { enabled: true, keep_days: 7, next_at: null, exports: [] }
const copy = (status: Export['status'], fields: Partial<Export> = {}): Export => ({
  id: 'e1',
  status,
  by_staff: false,
  created_at: '2026-12-01T10:00:00Z',
  ready_at: status === 'ready' ? '2026-12-01T10:05:00Z' : null,
  expires_at: status === 'ready' ? '2026-12-08T10:05:00Z' : null,
  ...fields,
})

const standing = (fields: Partial<Standing>): Standing => ({ ...NOTHING, ...fields })

const askButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Ask for a copy' })

describe('DataExport', () => {
  const originalFetch = globalThis.fetch
  const originalLocation = window.location

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'csrftoken=token'
    const standIn = { href: '', origin: 'http://example.test', pathname: '/profile/details', search: '' }
    Object.defineProperty(window, 'location', { value: standIn, writable: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    globalThis.fetch = originalFetch
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
  })

  it('says what a copy is and how long it can be downloaded, where a notice leads to', () => {
    const { container, rerender } = render(<DataExport standing={NOTHING} />)

    expect(container.querySelector('#data-export')?.textContent).toContain('Your data')
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeTruthy()
    expect(
      screen.getByText(
        "Get a copy of what your account holds, with the files you uploaded. Preparing it can take a while, so we tell you when it's ready. It can be downloaded for 7 days."
      )
    ).toBeTruthy()
    expect(askButton().disabled).toBe(false)
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText(/^You can ask/)).toBeNull()

    rerender(<DataExport standing={standing({ keep_days: 1 })} />)
    expect(screen.getByText(/It can be downloaded for a day\.$/)).toBeTruthy()
  })

  it('asks once, held shut meanwhile, and reads the page again', async () => {
    let answer!: (response: Response) => void
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)))
    render(<DataExport standing={NOTHING} />)

    await userEvent.click(askButton())

    expect(askButton().disabled).toBe(true)
    await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledOnce())
    const [request] = vi.mocked(globalThis.fetch).mock.calls[0] as [Request]
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/me/data-export/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    answer(new Response('{}', { status: 202, headers: { 'Content-Type': 'application/json' } }))
    await vi.waitFor(() => expect(router.refresh).toHaveBeenCalledOnce())
    expect(askButton().disabled).toBe(false)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it.each([
    ['reads the page again where it may not be asked for now, which says why', 409, 1, []],
    ['says so when it could not be asked for', 500, 0, [['Your copy could not be asked for. Try again.']]],
  ])('%s', async (_what, status, refreshed, said) => {
    globalThis.fetch = vi.fn(
      async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json' } })
    )
    render(<DataExport standing={NOTHING} />)

    await userEvent.click(askButton())

    await vi.waitFor(() => expect(askButton().disabled).toBe(false))
    expect(router.refresh).toHaveBeenCalledTimes(refreshed)
    expect(vi.mocked(toast.error).mock.calls).toEqual(said)
  })

  it('asks under a new key once one went through, and under the same one until then', async () => {
    const statuses = [500, 202, 202]
    globalThis.fetch = vi.fn(
      async () => new Response('{}', { status: statuses.shift(), headers: { 'Content-Type': 'application/json' } })
    )
    render(<DataExport standing={NOTHING} />)

    for (const calls of [1, 2, 3]) {
      await userEvent.click(askButton())
      await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(calls))
      await vi.waitFor(() => expect(askButton().disabled).toBe(false))
    }

    const keys = vi
      .mocked(globalThis.fetch)
      .mock.calls.map(([sent]) => (sent as Request).headers.get('Idempotency-Key'))
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })

  it.each(['queued', 'building'] as const)('looks again every few seconds while one is %s', (status) => {
    vi.useFakeTimers()
    const { rerender, unmount } = render(
      <DataExport standing={standing({ next_at: '2026-12-02T10:00:00Z', exports: [copy(status)] })} />
    )
    expect(screen.getByText('Asked for Dec 1, 2026, 10:00 AM')).toBeTruthy()
    expect(screen.getByText('Being prepared. You can leave this page.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(screen.queryByText(/^You can ask/)).toBeNull()
    expect(askButton().disabled).toBe(true)

    act(() => vi.advanceTimersByTime(LOOK_AGAIN_MS - 1))
    expect(router.refresh).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(LOOK_AGAIN_MS + 1))
    expect(router.refresh).toHaveBeenCalledTimes(2)

    rerender(<DataExport standing={standing({ exports: [copy('ready')] })} />)
    act(() => vi.advanceTimersByTime(LOOK_AGAIN_MS * 3))
    expect(router.refresh).toHaveBeenCalledTimes(2)
    unmount()
  })

  it('downloads a ready one from the API, saying until when, and when the next can be asked for', async () => {
    render(<DataExport standing={standing({ next_at: '2026-12-02T10:00:00Z', exports: [copy('ready')] })} />)

    expect(screen.getByText('Ready to download until Dec 8, 2026, 10:05 AM.')).toBeTruthy()
    expect(screen.getByText('You can ask for the next one from Dec 2, 2026, 10:00 AM.')).toBeTruthy()
    expect(askButton().disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(window.location.href).toBe('http://api.example.test/v0/users/me/data-export/e1/download/')
  })

  it('says a failed one has to be asked for again', () => {
    render(<DataExport standing={standing({ exports: [copy('failed')] })} />)

    expect(screen.getByText("This one couldn't be made. Ask for it again.")).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(askButton().disabled).toBe(false)
  })

  it('offers no asking while it is switched off, only what staff prepared', () => {
    render(
      <DataExport
        standing={standing({
          enabled: false,
          next_at: '2026-12-02T10:00:00Z',
          exports: [copy('ready', { by_staff: true })],
        })}
      />
    )

    expect(screen.getByText('Prepared for you by staff Dec 1, 2026, 10:00 AM')).toBeTruthy()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Download'])
    expect(screen.queryByText(/^You can ask/)).toBeNull()
  })
})

describe('DataExport on the way back from proving it is them', () => {
  it('asks for the copy', () =>
    afterProving(async (sent) => {
      returningFrom('data-export:ask', null, '/profile/details')
      render(<DataExport standing={NOTHING} />)

      await sent('POST', '/v0/users/me/data-export/')
      await vi.waitFor(() => expect(router.refresh).toHaveBeenCalled())
    }))
})
