import { PersonalAccessTokensList } from '@/components/app-auth/PersonalAccessTokensList'

import { afterProving, returningFrom } from '@/__tests__/support/proving'
import { hasPassed } from '@/lib/usePersonalAccessTokens'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SCOPES = [{ name: 'users:manage:user', label: 'Manage people' }]
const LATER = '2999-01-02T03:04:05Z'
const EARLIER = '2001-01-02T03:04:05Z'

function token(fields: Record<string, unknown>) {
  return {
    id: 't1',
    name: 'CI',
    scopes: [],
    expires_at: null,
    last_used_at: null,
    token: null,
    created_at: EARLIER,
    updated_at: EARLIER,
    ...fields,
  } as unknown as Parameters<typeof PersonalAccessTokensList>[0]['initialTokens'][number]
}

function day(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function rowOf(name: string) {
  return screen.getByText(name).closest('li') as HTMLElement
}

/** Presses one's delete, and yes to what it asks. */
async function deleteOne(name: string) {
  await userEvent.click(within(rowOf(name)).getByRole('button', { name: 'Delete' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('hasPassed', () => {
  it('is true from the moment itself on', () => {
    expect(hasPassed('1970-01-01T00:00:01Z', 1_000)).toBe(true)
    expect(hasPassed('1970-01-01T00:00:01Z', 1_001)).toBe(true)
    expect(hasPassed('1970-01-01T00:00:01Z', 999)).toBe(false)
  })

  it('reads the clock unless told the time', () => {
    expect(hasPassed(EARLIER)).toBe(true)
    expect(hasPassed(LATER)).toBe(false)
  })
})

describe('PersonalAccessTokensList', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('says what a token is for, and when there are none', () => {
    render(<PersonalAccessTokensList initialTokens={[]} scopes={SCOPES} longest={null} />)

    expect(screen.getByText('Personal access tokens')).toBeTruthy()
    expect(
      screen.getByText(
        'A token lets a script or a command line call the API as you, with only what you give it. Keep it like a password.'
      )
    ).toBeTruthy()
    expect(screen.getByText('You have no tokens.')).toBeTruthy()
  })

  it('lists each token with what it may do, how long it lasts and when it was last used', () => {
    render(
      <PersonalAccessTokensList
        initialTokens={[
          token({ id: 'a', name: 'Deploys', scopes: ['users:manage:user', 'other:read:x'], expires_at: LATER }),
          token({ id: 'b', name: 'Cron', last_used_at: EARLIER }),
          token({ id: 'c', name: 'Old', expires_at: EARLIER }),
        ]}
        scopes={SCOPES}
        longest={null}
      />
    )

    const deploys = rowOf('Deploys')
    expect(within(deploys).getByText('Manage people · other:read:x')).toBeTruthy()
    expect(within(deploys).getByText(`Expires ${day(LATER)} · Never used`)).toBeTruthy()
    const cron = rowOf('Cron')
    expect(within(cron).getByText('Only what needs no permission')).toBeTruthy()
    expect(within(cron).getByText(`Never expires · Last used ${day(EARLIER)}`)).toBeTruthy()
    expect(within(rowOf('Old')).getByText(`Expired ${day(EARLIER)} · Never used`)).toBeTruthy()
  })

  it('reads a token whose scopes were not answered as one given none', () => {
    render(
      <PersonalAccessTokensList
        initialTokens={[token({ name: 'Bare', scopes: undefined })]}
        scopes={SCOPES}
        longest={null}
      />
    )

    expect(within(rowOf('Bare')).getByText('Only what needs no permission')).toBeTruthy()
  })

  it('asks before deleting one, saying which and what it ends, and deletes nothing yet', async () => {
    globalThis.fetch = vi.fn()
    render(<PersonalAccessTokensList initialTokens={[token({ name: 'Deploys' })]} scopes={SCOPES} longest={null} />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete \u201cDeploys\u201d?' })
    expect(within(dialog).getByText("Anything using it stops working at once. This can't be undone.")).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Delete' }).className).toContain('destructive')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('deletes one, leaving the others', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    render(
      <PersonalAccessTokensList
        initialTokens={[token({ id: 'a', name: 'Deploys' }), token({ id: 'b', name: 'Cron' })]}
        scopes={SCOPES}
        longest={null}
      />
    )

    await deleteOne('Deploys')

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('DELETE')
    expect(new URL(request.url).pathname).toBe('/v0/personal-access-tokens/a/')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(screen.queryByText('Deploys')).toBeNull()
    expect(screen.getByText('Cron')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Token deleted.')
    // What changed is shown already, so the page isn't read again.
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('deletes, on the way back from proving it is them, exactly the token the person asked for', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    const pending = { token: 'r', name: 'tokens:revoke', args: 'b', path: '/profile/tokens', at: Date.now() }
    sessionStorage.setItem('pending-act', JSON.stringify(pending))
    window.history.replaceState(null, '', '/profile/tokens?resume=r')

    render(
      <PersonalAccessTokensList
        initialTokens={[token({ id: 'a', name: 'Deploys' }), token({ id: 'b', name: 'Cron' })]}
        scopes={SCOPES}
        longest={null}
      />
    )

    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Token deleted.'))
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(new URL(request.url).pathname).toBe('/v0/personal-access-tokens/b/')
    expect(screen.getByText('Deploys')).toBeTruthy()
    window.history.replaceState(null, '', '/')
  })

  it('tries a failed delete again under the same key, so a lost answer is not acted on twice', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }))
    globalThis.fetch = fetchMock
    render(
      <PersonalAccessTokensList
        initialTokens={[token({ id: 'a', name: 'Deploys' }), token({ id: 'b', name: 'Cron' })]}
        scopes={SCOPES}
        longest={null}
      />
    )

    await deleteOne('Deploys')
    // It still asks, so that they can try again.
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await deleteOne('Cron')

    const [first, again, other] = fetchMock.mock.calls.map((call) =>
      (call as unknown as [Request])[0].headers.get('Idempotency-Key')
    )
    expect(again).toBe(first)
    expect(other).not.toBe(first)
  })

  it("keeps a token it could not delete, with the backend's word or its own", async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(404, { detail: 'Not found.' }))
    render(<PersonalAccessTokensList initialTokens={[token({ name: 'Deploys' })]} scopes={SCOPES} longest={null} />)

    await deleteOne('Deploys')

    expect(screen.getByText('Deploys')).toBeTruthy()
    expect(toast.error).toHaveBeenCalledWith('Not found.')

    globalThis.fetch = vi.fn(async () => new Response(null, { status: 500 }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

    expect(toast.error).toHaveBeenLastCalledWith('Could not delete the token.')
  })

  it('holds the button down while the token is going, and lets go when it stays', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)))
    render(<PersonalAccessTokensList initialTokens={[token({ name: 'Deploys' })]} scopes={SCOPES} longest={null} />)
    await deleteOne('Deploys')

    const button = within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', { name: 'Delete' })
    expect(button.disabled).toBe(true)
    answer(new Response(null, { status: 500 }))
    await vi.waitFor(() => expect(button.disabled).toBe(false))
  })

  it('makes one, shows its token once and lists it first', async () => {
    const made = token({ id: 'n', name: 'New one', token: 'pat_the-token' })
    globalThis.fetch = vi.fn(async () => jsonResponse(201, made))
    render(<PersonalAccessTokensList initialTokens={[token({ name: 'Cron' })]} scopes={SCOPES} longest={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New token' }))
    await userEvent.type(screen.getByLabelText('Name'), 'New one')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    const issued = await screen.findByRole('status')
    expect(within(issued).getByText('Copy your token now')).toBeTruthy()
    expect(
      within(issued).getByText('It is shown this once: only its checksum is kept. If you lose it, make another.')
    ).toBeTruthy()
    expect(within(issued).queryByText('pat_the-token')).toBeNull()
    await userEvent.click(within(issued).getByRole('button', { name: 'Show' }))
    expect(within(issued).getByText('pat_the-token')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((row) => row.querySelector('.font-medium')?.textContent)).toEqual([
      'New one',
      'Cron',
    ])
    expect(screen.queryByLabelText('Name')).toBeNull()

    await userEvent.click(within(issued).getByRole('button', { name: 'Done' }))

    expect(screen.queryByText('pat_the-token')).toBeNull()
  })

  it('shows no token when the answer carried none', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(201, token({ id: 'n', name: 'New one' })))
    render(<PersonalAccessTokensList initialTokens={[]} scopes={SCOPES} longest={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New token' }))
    await userEvent.type(screen.getByLabelText('Name'), 'New one')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    expect(await screen.findByText('New one')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('puts the form away again without making anything', async () => {
    render(<PersonalAccessTokensList initialTokens={[]} scopes={SCOPES} longest={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New token' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByLabelText('Name')).toBeNull()
    expect(screen.getByRole('button', { name: 'New token' })).toBeTruthy()
  })
})

describe('PersonalAccessTokensList on the way back from proving who is making one', () => {
  it('opens the form again, which makes the token as filled in', () =>
    afterProving(
      async (sent) => {
        returningFrom(
          'tokens:make',
          { state: { name: 'CI', scopes: [], expiry: 'longest', day: '' }, version: null },
          '/profile/tokens'
        )
        render(<PersonalAccessTokensList initialTokens={[]} scopes={SCOPES} longest={null} />)

        expect(await (await sent('POST', '/v0/personal-access-tokens/')).json()).toMatchObject({ name: 'CI' })
      },
      { id: 't1', name: 'CI', token: 'pat_secret' }
    ))
})

describe('PersonalAccessTokensList rendered on the server', () => {
  it('shows no form, whatever this browser kept: only the browser knows what came back', () => {
    returningFrom(
      'tokens:make',
      { state: { name: 'CI', scopes: [], expiry: 'longest', day: '' }, version: null },
      '/profile/tokens'
    )

    expect(
      renderToString(<PersonalAccessTokensList initialTokens={[]} scopes={SCOPES} longest={null} />)
    ).not.toContain('<form')
    sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })
})
