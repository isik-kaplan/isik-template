import { AddressCodeCard } from '@/components/app-invitations/AddressCodeCard'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const AWAITED = { email: 'new@x.test', invited_by: 'Boss' }

function answering(status: number, body: object = {}) {
  const sent: Request[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    if (input instanceof Request) sent.push(input)
    return Response.json({ status, ...body }, { status })
  })
  return sent
}

async function enter(code: string) {
  const user = userEvent.setup()
  render(await AddressCodeCard({ awaited: AWAITED }))
  if (code) await user.type(screen.getByLabelText('Code'), code)
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
}

describe('AddressCodeCard', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ['Boss', "We mailed a code to new@x.test. Enter it to accept Boss's invitation."],
    [null, 'We mailed a code to new@x.test. Enter it to accept the invitation.'],
  ])('says where the code went and what it is for, sent by %s', async (invited_by, body) => {
    render(await AddressCodeCard({ awaited: { ...AWAITED, invited_by } }))

    expect(screen.getByText('Confirm your address')).toBeTruthy()
    expect(screen.getByText(body)).toBeTruthy()
    const field = screen.getByLabelText('Code') as HTMLInputElement
    expect([field.autocomplete, field.value]).toEqual(['one-time-code', ''])
    expect(screen.getByRole('link', { name: 'Back to login' }).getAttribute('href')).toBe('/auth/login')
  })

  it('sends the code, trimmed, and goes in', async () => {
    const sent = answering(200, { data: { user: {} }, meta: { is_authenticated: true } })

    await enter(' ABCD-EFGH ')

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/'))
    expect(router.refresh).toHaveBeenCalled()
    expect(new URL(sent[0].url).pathname).toBe('/v0/browser/auth/email/verify')
    expect(await sent[0].json()).toEqual({ key: 'ABCD-EFGH' })
    // The screen is leaving, so the button stays shut rather than offering a second submit.
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveProperty('disabled', true)
  })

  it('refuses an empty code without asking the server', async () => {
    const sent = answering(200)

    await enter('')

    expect(await screen.findByText('Enter the code we mailed you.')).toBeTruthy()
    expect(sent).toEqual([])
  })

  it.each(['key', undefined])('says why a code was refused: about %s', async (param) => {
    answering(400, { errors: [{ code: 'incorrect_code', param, message: 'Incorrect code.' }] })

    await enter('WRONG')

    expect(await screen.findByText('Incorrect code.')).toBeTruthy()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('sends somebody whose code is over back to log in', async () => {
    answering(409)

    await enter('ABCD-EFGH')

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("That code doesn't work here any more. Log in again for a new one.")
    )
    expect(router.push).not.toHaveBeenCalled()
  })

  it.each([
    [200, 'success', 'Another code is on its way.'],
    [409, 'error', "Couldn't mail another code. Log in again for a new one."],
  ] as const)('asks for another code, answered %s', async (status, kind, words) => {
    const sent = answering(status)
    render(await AddressCodeCard({ awaited: AWAITED }))

    await userEvent.click(screen.getByRole('button', { name: 'Mail me another code' }))

    await vi.waitFor(() => expect(toast[kind]).toHaveBeenCalledWith(words))
    expect(new URL(sent[0].url).pathname).toBe('/v0/browser/auth/email/verify/resend')
  })
})
