import { PersonalAccessTokenForm } from '@/components/app-auth/PersonalAccessTokenForm'

import { afterProving, returningFrom } from '@/__tests__/support/proving'
import { endOfDay } from '@/lib/endOfDay'
import { expiresAt, expiriesWithin } from '@/lib/useMakeToken'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SCOPES = [{ name: 'users:manage:user', label: 'Manage people' }]
const DAY = 24 * 60 * 60 * 1000

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const name = () => screen.getByLabelText('Name') as HTMLInputElement
const expiry = () => screen.getByLabelText('Expires') as HTMLSelectElement

describe('expiresAt', () => {
  it.each([
    ['7', 7],
    ['30', 30],
    ['90', 90],
    ['365', 365],
  ] as const)('counts %s days from now', (choice, days) => {
    expect(expiresAt(choice, '', 1_000)).toBe(new Date(1_000 + days * DAY).toISOString())
  })

  it('is nothing for a token that lasts as long as it may, which the backend fills in', () => {
    expect(expiresAt('longest', '', 1_000)).toBeUndefined()
  })

  it('is the end of the day picked', () => {
    expect(expiresAt('day', '2031-03-04', 1_000)).toBe(endOfDay('2031-03-04'))
  })

  it('counts from the moment it is asked, unless told otherwise', () => {
    vi.useFakeTimers({ now: 5_000 })
    try {
      expect(expiresAt('7', '')).toBe(new Date(5_000 + 7 * DAY).toISOString())
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('expiriesWithin', () => {
  it.each([
    [null, ['7', '30', '90', '365', 'day', 'longest']],
    [undefined, ['7', '30', '90', '365', 'day', 'longest']],
    [365, ['7', '30', '90', 'day', 'longest']],
    [31, ['7', '30', 'day', 'longest']],
    [30, ['7', 'day', 'longest']],
    [1, ['day', 'longest']],
  ])('leaves out what a limit of %s days would refuse', (longest, offered) => {
    expect(expiriesWithin(longest)).toEqual(offered)
  })
})

describe('PersonalAccessTokenForm', () => {
  const originalFetch = globalThis.fetch
  const onMade = vi.fn()
  const onCancel = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('offers each lifetime, thirty days by default, and the scopes it may be given', () => {
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    expect(expiry().value).toBe('30')
    expect([...expiry().options].map((option) => [option.value, option.textContent])).toEqual([
      ['7', 'In 7 days'],
      ['30', 'In 30 days'],
      ['90', 'In 90 days'],
      ['365', 'In a year'],
      ['day', 'On a day I pick'],
      ['longest', 'Never'],
    ])
    expect(screen.getByRole('group', { name: 'What it may do' })).toBeTruthy()
  })

  it.each([
    [undefined, 'As long as I may', '30'],
    [45, 'In 45 days, the longest you may', '30'],
    [7, 'In 7 days, the longest you may', 'longest'],
    [1, 'In 1 day, the longest you may', 'longest'],
  ])('names the most a limit of %s days allows, and starts on thirty where it may', (longest, words, chosen) => {
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={longest} onMade={onMade} onCancel={onCancel} />)

    expect([...expiry().options].at(-1)?.textContent).toBe(words)
    expect(expiry().value).toBe(chosen)
  })

  it('ends on a day they pick, which it asks for only then and won’t go without', async () => {
    vi.useFakeTimers({ now: new Date('2031-03-04T12:00:00Z'), toFake: ['Date'] })
    const fetchMock = vi.fn(async () => jsonResponse(201, { id: 't1' }))
    globalThis.fetch = fetchMock
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={10} onMade={onMade} onCancel={onCancel} />)
    expect(screen.queryByRole('button', { name: /Last day/ })).toBeNull()

    await userEvent.type(name(), 'CI')
    await userEvent.selectOptions(expiry(), 'day')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))
    // Beside the field it is about.
    expect(expiry().parentElement!.textContent).toContain("Pick the token's last day.")
    expect(fetchMock).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /Last day/ }))
    const days = screen
      .getAllByRole<HTMLButtonElement>('button')
      .filter(({ textContent }) => /^\d+$/.test(textContent!))
    const open = days.filter(({ disabled }) => !disabled).map(({ textContent }) => textContent)
    expect(open).toEqual(['4', '5', '6', '7', '8', '9', '10', '11', '12', '13'])
    await userEvent.click(days.find(({ textContent }) => textContent === '9')!)
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))
    vi.useRealTimers()

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(await request.json()).toEqual({ name: 'CI', scopes: [], expires_at: endOfDay('2031-03-09') })
  })

  it("says how long the backend lets a token last when it's asked for longer", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        expires_at: [{ message: 'A token of yours can work for at most 90 days.', code: 'invalid' }],
      })
    )
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), 'CI')
    await userEvent.selectOptions(expiry(), '365')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    expect(await screen.findByText('A token of yours can work for at most 90 days.')).toBeTruthy()
  })

  it('asks for a name before sending anything', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    expect(screen.getByText('Give the token a name.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the name trimmed, what was ticked and when it ends, under an idempotency key', async () => {
    const made = { id: 't1', name: 'CI', scopes: ['users:manage:user'], token: 'pat_x' }
    const fetchMock = vi.fn(async () => jsonResponse(201, made))
    globalThis.fetch = fetchMock
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), ' CI ')
    await userEvent.click(screen.getByRole('checkbox', { name: /Manage people/ }))
    await userEvent.selectOptions(expiry(), '7')
    const before = Date.now()
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('POST')
    expect(new URL(request.url).pathname).toBe('/v0/personal-access-tokens/')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    const body = await request.json()
    expect(body).toEqual({ name: 'CI', scopes: ['users:manage:user'], expires_at: expect.any(String) })
    const ends = new Date(body.expires_at).getTime()
    expect(ends).toBeGreaterThanOrEqual(before + 7 * DAY)
    expect(ends).toBeLessThanOrEqual(Date.now() + 7 * DAY)
    expect(onMade).toHaveBeenCalledWith(made)
  })

  it('leaves the end out for a token that lasts as long as it may', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, { id: 't1' }))
    globalThis.fetch = fetchMock
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), 'CI')
    await userEvent.selectOptions(expiry(), 'longest')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(await request.json()).toEqual({ name: 'CI', scopes: [] })
  })

  it("shows the backend's word on what it could not do", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        non_field_errors: [
          { message: 'You can have at most 50 tokens. Delete one you no longer use.', code: 'invalid' },
        ],
      })
    )
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), 'CI')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    expect(await screen.findByText('You can have at most 50 tokens. Delete one you no longer use.')).toBeTruthy()
    expect(onMade).not.toHaveBeenCalled()
  })

  it('says so in its own words when making it fails with nothing to show', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 500 }))
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.type(name(), 'CI')
    await userEvent.click(screen.getByRole('button', { name: 'Make token' }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not make the token.'))
  })

  it('is put away without sending anything', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock
    render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={onCancel} />)

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('PersonalAccessTokenForm on the way back from proving who is making it', () => {
  it('makes the token as filled in', () =>
    afterProving(
      async (sent) => {
        const onMade = vi.fn()
        returningFrom(
          'tokens:make',
          { state: { name: 'CI', scopes: [], expiry: 'longest', day: '' }, version: null },
          '/profile/tokens'
        )
        render(<PersonalAccessTokenForm scopes={SCOPES} longest={null} onMade={onMade} onCancel={vi.fn()} />)

        expect(await (await sent('POST', '/v0/personal-access-tokens/')).json()).toMatchObject({ name: 'CI' })
        await vi.waitFor(() => expect(onMade).toHaveBeenCalled())
      },
      { id: 't1', name: 'CI', token: 'pat_secret' }
    ))
})
