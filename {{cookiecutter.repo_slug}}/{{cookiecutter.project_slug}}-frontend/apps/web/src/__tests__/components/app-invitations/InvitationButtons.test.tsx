import { InvitationAnswer } from '@/components/app-invitations/InvitationAnswer'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'
import { JoinLinkUrl } from '@/components/app-invitations/JoinLinkUrl'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'

import { confirming } from '@/__tests__/support/confirming'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))

const originalFetch = globalThis.fetch
let fetchMock: ReturnType<typeof vi.fn>
function answering(status: number) {
  fetchMock = vi.fn(async (_request: RequestInfo | URL) => new Response(status === 204 ? null : '{}', { status }))
  globalThis.fetch = fetchMock
}
const sent = (at = 0) => {
  const request = fetchMock.mock.calls[at][0] as Request
  return [request.method, new URL(request.url).pathname, request.headers.get('If-Match')]
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('WithdrawInvitationButton', () => {
  it('withdraws it whatever its version, under a key, then reads the page again', async () => {
    answering(204)
    render(<WithdrawInvitationButton id="i1" />)

    await confirming(
      screen.getByRole('button', { name: 'Withdraw' }),
      'Withdraw this invitation?Its link stops working at once. You can invite them again.'
    )

    expect(sent()).toEqual(['DELETE', '/v0/invitations/i1/', '*'])
    expect((fetchMock.mock.calls[0][0] as Request).headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Invitation withdrawn.')
    expect(refresh).toHaveBeenCalled()
  })

  it('says so when that fails', async () => {
    answering(500)
    render(<WithdrawInvitationButton id="i1" />)

    await confirming(screen.getByRole('button', { name: 'Withdraw' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't withdraw the invitation.")
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('JoinLinkActions', () => {
  it('offers revoking an open link and deleting an unused one', async () => {
    answering(200)
    render(<JoinLinkActions id="l1" used={false} revoked={false} />)

    await confirming(
      screen.getByRole('button', { name: 'Revoke' }),
      "Revoke this join link?Nobody can sign up through it any more. A revoked link can't be opened again."
    )
    expect(sent()).toEqual(['POST', '/v0/join-links/l1/revoke/', '*'])
    expect(toast.success).toHaveBeenCalledWith('Join link revoked.')

    answering(204)
    const deletes = screen.getByRole('button', { name: 'Delete' })
    expect(deletes.className).toContain('bg-destructive')
    await confirming(deletes, "Delete this join link?Nobody can sign up through it any more. This can't be undone.")
    expect(sent()).toEqual(['DELETE', '/v0/join-links/l1/', '*'])
    expect(toast.success).toHaveBeenCalledWith('Join link deleted.')
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it("leaves for the list once deleted from the link's own page, which would find nothing", async () => {
    answering(204)
    render(<JoinLinkActions id="l1" used={false} revoked gone="/join-links" />)

    await confirming(screen.getByRole('button', { name: 'Delete' }))

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/join-links'))
    expect(refresh).not.toHaveBeenCalled()
  })

  it('offers neither on a revoked link somebody used', () => {
    render(<JoinLinkActions id="l1" used revoked />)

    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('says which failed', async () => {
    answering(500)
    render(<JoinLinkActions id="l1" used={false} revoked={false} />)

    await confirming(screen.getByRole('button', { name: 'Revoke' }))
    // It stays open on a failure, to be tried again.
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await confirming(screen.getByRole('button', { name: 'Delete' }))

    expect(vi.mocked(toast.error).mock.calls).toEqual([
      ["Couldn't revoke the join link."],
      ["Couldn't delete the join link."],
    ])
  })
})

describe('JoinLinkUrl', () => {
  it('shows the link to copy, selected whole on focus', () => {
    render(<JoinLinkUrl url="https://example.test/auth/invitation/abc" label="Link for Onboarding" />)
    const field = screen.getByRole('textbox', { name: 'Link for Onboarding' }) as HTMLInputElement
    const select = vi.spyOn(field, 'select')

    fireEvent.focus(field)

    expect([field.value, field.readOnly]).toEqual(['https://example.test/auth/invitation/abc', true])
    expect(select).toHaveBeenCalled()
  })
})

describe('InvitationAnswer', () => {
  it('accepting carries the invitation into signup', async () => {
    answering(204)
    render(<InvitationAnswer token="tok" declinable />)

    await userEvent.click(screen.getByRole('button', { name: 'Accept and sign up' }))

    expect(sent()).toEqual(['POST', '/v0/invitation-tokens/tok/claim/', null])
    expect(push).toHaveBeenCalledWith('/auth/signup')
    expect((screen.getByRole('button', { name: 'Accept and sign up' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('declining says so in place of the buttons', async () => {
    answering(204)
    render(<InvitationAnswer token="tok" declinable />)

    await userEvent.click(screen.getByRole('button', { name: 'Decline' }))

    expect(sent()).toEqual(['POST', '/v0/invitation-tokens/tok/decline/', null])
    expect(screen.getByText('You declined the invitation.')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('a link asked nobody, so it offers no decline', () => {
    render(<InvitationAnswer token="tok" declinable={false} />)

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Accept and sign up'])
  })

  it('a spent one says so whichever was asked', async () => {
    answering(404)
    render(<InvitationAnswer token="tok" declinable />)

    await userEvent.click(screen.getByRole('button', { name: 'Accept and sign up' }))
    await userEvent.click(screen.getByRole('button', { name: 'Decline' }))

    expect(vi.mocked(toast.error).mock.calls).toEqual([
      ['This invitation is no longer open. Ask whoever sent it for a new one.'],
      ['This invitation is no longer open. Ask whoever sent it for a new one.'],
    ])
    expect(push).not.toHaveBeenCalled()
  })
})

describe('JoinLinkActions on the way back from proving who is revoking', () => {
  it('revokes the link it was asked for', () =>
    afterProving(async (sent) => {
      returningFrom('join-links:revoke', { id: 'l2' }, '/join-links')
      render(<JoinLinkActions id="l1" used={false} revoked={false} />)

      await sent('POST', '/v0/join-links/l2/revoke/')
    }))
})
