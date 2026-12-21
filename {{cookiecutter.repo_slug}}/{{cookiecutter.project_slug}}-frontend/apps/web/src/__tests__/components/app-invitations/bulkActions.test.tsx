import { InvitationsBulkActions } from '@/components/app-invitations/InvitationsBulkActions'
import { JoinLinksBulkActions } from '@/components/app-invitations/JoinLinksBulkActions'
import { BulkSelection } from '@/components/app/BulkSelection'

import { answering, confirm, picked, sentTo } from '@/__tests__/support/bulk'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const originalFetch = globalThis.fetch

describe('invitations and join links in bulk', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    [<InvitationsBulkActions key="i" />, 'Withdraw', '/v0/invitations/withdraw/', 'Invitations withdrawn.'],
    [<JoinLinksBulkActions key="j" />, 'Revoke', '/v0/join-links/revoke/', 'Join links revoked.'],
  ])('%#: acts on every picked one at once', async (actions, name, path, said) => {
    const fetchMock = answering(204, null)
    picked(actions)

    await confirm(name)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(said))
    expect(sentTo(fetchMock)).toEqual([`POST ${path}`])
    expect(JSON.parse(await (fetchMock.mock.calls[0][0] as Request).text())).toEqual({ ids: ['a', 'b'] })
    expect(refresh).toHaveBeenCalled()
  })

  it.each([
    [<InvitationsBulkActions key="i" />, 'Withdraw', 'No invitation was withdrawn - try again.'],
    [<JoinLinksBulkActions key="j" />, 'Revoke', 'No link was revoked - try again.'],
  ])('%#: says none was changed when it is refused', async (actions, name, said) => {
    answering(400, '{}')
    picked(actions)

    await confirm(name)

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(said))
  })

  it('revokes the links picked then, on the way back from proving who is acting', () =>
    afterProving(async (sent) => {
      returningFrom('join-links:revoke-picked', ['a'], '/join-links')
      render(
        <BulkSelection ids={['a']}>
          <JoinLinksBulkActions />
        </BulkSelection>
      )

      expect(await (await sent('POST', '/v0/join-links/revoke/')).json()).toEqual({ ids: ['a'] })
    }))
})
