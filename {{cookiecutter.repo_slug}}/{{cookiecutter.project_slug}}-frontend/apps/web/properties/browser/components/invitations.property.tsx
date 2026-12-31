import { AddressCodeCard } from '@/components/app-invitations/AddressCodeCard'
import { InvitationAnswer } from '@/components/app-invitations/InvitationAnswer'
import { InviteForm } from '@/components/app-invitations/InviteForm'
import { InvitedAsNotice } from '@/components/app-invitations/InvitedAsNotice'
import { JoinLinkActions } from '@/components/app-invitations/JoinLinkActions'
import { JoinLinkForm } from '@/components/app-invitations/JoinLinkForm'
import { WithdrawInvitationButton } from '@/components/app-invitations/WithdrawInvitationButton'

import InvitationDetailPage from '@/app/admin/invitations/[id]/page'
import NewInvitationPage from '@/app/admin/invitations/new/page'
import InvitationListPage from '@/app/admin/invitations/page'
import JoinLinkDetailPage from '@/app/admin/join-links/[id]/page'
import NewJoinLinkPage from '@/app/admin/join-links/new/page'
import JoinLinksPage from '@/app/admin/join-links/page'
import InvitationPage from '@/app/auth/invitation/[token]/page'
import { awaitedCode, invitedAs } from '@/lib/invited'

import { confirming, freshDom } from '../../support/dom'
import { NOT_FOUND, navigation, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// Each page reads only these; the drawn answers stand in for the API.
const api = vi.hoisted(() => ({
  me: vi.fn(),
  permissions: vi.fn(),
  invitations: vi.fn(),
  invitation: vi.fn(),
  groups: vi.fn(),
  joinLinks: vi.fn(),
  joinLink: vi.fn(),
  invitationByToken: vi.fn(),
  carriedInvitation: vi.fn(),
}))
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => api }))
vi.mock('@/lib/getSession', async (actual) => ({
  ...(await actual<typeof import('@/lib/getSession')>()),
  redirectIfAuthenticated: async () => undefined,
}))
// The search behind it is the search property's; here only what it hands back counts.
vi.mock('@/components/app/RemoteMultiPicker', () => ({
  RemoteMultiPicker: ({
    onChange,
    removeLabel,
  }: {
    onChange: (picked: { value: string; label: string }[]) => void
    removeLabel: (name: string) => string
  }) => (
    <button type="button" onClick={() => onChange([{ value: 'g2', label: 'support' }])} title={removeLabel('support')}>
      pick a group
    </button>
  ),
}))
// INVITATIONS__ENABLED as the example draws it; every other setting as the project has it.
const switches = vi.hoisted(() => ({ on: true }))
vi.mock('@/config/public', async (actual) => {
  const real = await actual<typeof import('@/config/public')>()
  const CONFIG = new Proxy(real.CONFIG, {
    get: (target, key: string) =>
      key === 'INVITATIONS' ? { ENABLED: switches.on } : target[key as keyof typeof target],
  })
  return { ...real, CONFIG }
})

const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const word = fc.stringMatching(/^[A-Z][a-z]{2,9}$/)
const when = fc.option(fc.constantFrom('2027-01-02T12:00:00Z', '2029-06-30T08:00:00Z'), { nil: null })
const NAMES = ['users:manage:user', 'users:grant:rights'] as const

// Who is asking: the right to change, staff's read, both or neither.
const asker = (permission: string) =>
  fc.record({
    is_superuser: fc.boolean(),
    is_staff: fc.boolean(),
    permissions: fc.subarray([permission]),
  })

const invitation = fc.record({
  id: fc.uuid(),
  email: fc.emailAddress(),
  status: fc.constantFrom('pending', 'accepted', 'declined'),
  expired: fc.boolean(),
  expires_at: when,
  grants_is_staff: fc.boolean(),
  grants_is_superuser: fc.boolean(),
  grants_permissions: fc.subarray([...NAMES]),
  grants_groups: fc.array(fc.uuid(), { maxLength: 3 }),
  issued_by_name: fc.option(word, { nil: null }),
  accepted_by: fc.option(fc.uuid(), { nil: null }),
  accepted_by_name: fc.option(word, { nil: null }),
  strict_to_email: fc.boolean(),
  created_at: fc.constant('2026-12-01T09:30:00Z'),
})

const link = fc.record({
  id: fc.uuid(),
  label: word,
  token: fc.stringMatching(/^[A-Za-z0-9_-]{8,20}$/),
  is_revoked: fc.boolean(),
  max_uses: fc.option(fc.integer({ min: 1, max: 50 }), { nil: null }),
  redemption_count: fc.nat({ max: 50 }),
  expires_at: when,
  names_issuer: fc.boolean(),
  issued_by_name: fc.option(word, { nil: null }),
  created_at: fc.constant('2026-12-01T09:30:00Z'),
})

// Past the box that picks the row, where whoever looks may act on several.
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .slice(row.closest('table')!.querySelector('thead input[type="checkbox"]') ? 1 : 0)
    .map((cell) => cell.textContent)

const pickable = (row: HTMLElement) => within(row).queryByRole('checkbox') !== null

async function opened(page: () => Promise<React.ReactNode>) {
  try {
    render(<>{await resolveServerTree(await page())}</>)
    return 'shown'
  } catch (error) {
    if ((error as Error).message === NOT_FOUND) return 'not found'
    throw error
  }
}

describe('the invitations admin', () => {
  test.prop(
    [
      asker('invitations:issue:invitation'),
      fc.boolean(),
      fc.uniqueArray(invitation, { maxLength: 4, selector: (i) => i.id }),
    ],
    {
      // One giving nothing at all, one of each answer and one past its date: a shown list with all of them is a rare draw.
      examples: [
        [
          { is_superuser: true, is_staff: true, permissions: [] },
          true,
          (['pending', 'accepted', 'declined', 'pending'] as const).map((status, at) => ({
            id: `00000000-0000-1000-8000-00000000000${at}`,
            email: `${status}${at}@example.test`,
            status,
            expired: at === 3,
            expires_at: null,
            grants_is_staff: status === 'declined',
            grants_is_superuser: false,
            grants_permissions: [],
            // One with groups too: a short run can miss them.
            grants_groups: status === 'accepted' ? ['00000000-0000-1000-8000-0000000000aa'] : [],
            issued_by_name: null,
            accepted_by: null,
            accepted_by_name: null,
            strict_to_email: false,
            created_at: '2026-12-01T09:30:00Z',
          })),
        ],
      ],
    }
  )(
    'lists each invitation where it stands, to staff and inviters only, with withdraw only for a pending one',
    async (me, on, rows) => {
      freshDom()
      switches.on = on
      api.me.mockResolvedValue({ data: me })
      api.invitations.mockResolvedValue({ data: { total_pages: 1, results: rows } })
      const invites = on && (me.is_superuser || me.permissions.length > 0)
      const sees = on && (me.is_staff || invites)

      expect(await opened(() => InvitationListPage({ searchParams: Promise.resolve({}) }))).toBe(
        sees ? 'shown' : 'not found'
      )
      if (!sees) return
      expect(screen.queryByRole('link', { name: 'Invite someone' }) !== null).toBe(invites)
      const shown = screen.queryAllByRole('row').slice(1)
      expect(shown).toHaveLength(rows.length)
      rows.forEach((row, at) => {
        const [email, , status, issuer, , action] = cells(shown[at])
        expect(email).toBe(row.email)
        const standing = row.expired
          ? 'Expired'
          : { pending: 'Pending', accepted: 'Accepted', declined: 'Declined' }[row.status]
        expect(status).toBe(standing)
        expect(issuer).toBe(row.issued_by_name ?? 'Deleted account')
        if (invites) expect(action).toBe(row.status === 'pending' ? 'Withdraw' : '')
        // Only a pending one may be withdrawn, so only those are picked, by whoever may withdraw.
        expect(pickable(shown[at])).toBe(invites && row.status === 'pending')
      })
    }
  )

  test.prop([asker('invitations:issue:invitation'), fc.boolean(), fc.boolean()])(
    'offers the invite form only to whoever may invite, while invitations are on',
    async (me, on, readable) => {
      freshDom()
      switches.on = on
      api.me.mockResolvedValue({ data: me })
      api.permissions.mockResolvedValue({ data: readable ? [] : undefined })

      expect(await opened(NewInvitationPage)).toBe(
        on && (me.is_superuser || me.permissions.length > 0) ? 'shown' : 'not found'
      )
    }
  )

  test.prop(
    [
      asker('invitations:issue:public_invitation'),
      fc.boolean(),
      fc.uniqueArray(link, { maxLength: 4, selector: (l) => l.id }),
    ],
    {
      // A capped link and an uncapped one shown together, which a draw of up to four often misses.
      examples: [
        [
          { is_superuser: true, is_staff: true, permissions: [] },
          true,
          [null, 5].map((cap, at) => ({
            id: `00000000-0000-1000-8000-00000000001${at}`,
            label: `Link${at}`,
            token: `token${at}abc`,
            is_revoked: false,
            max_uses: cap,
            redemption_count: 1,
            expires_at: null,
            names_issuer: false,
            issued_by_name: null,
            created_at: '2026-12-01T09:30:00Z',
          })),
        ],
      ],
    }
  )('lists each join link on the site itself, with its uses, to staff and makers only', async (me, on, rows) => {
    freshDom()
    switches.on = on
    api.me.mockResolvedValue({ data: me })
    api.joinLinks.mockResolvedValue({ data: { total_pages: 1, results: rows } })
    const makes = on && (me.is_superuser || me.permissions.length > 0)
    const sees = on && (me.is_staff || makes)

    expect(await opened(() => JoinLinksPage({ searchParams: Promise.resolve({}) }))).toBe(sees ? 'shown' : 'not found')
    if (!sees) return
    expect(screen.queryByRole('link', { name: 'New join link' }) !== null).toBe(makes)
    const shown = screen.queryAllByRole('row').slice(1)
    rows.forEach((row, at) => {
      const [label, , uses] = cells(shown[at])
      expect(label).toBe(row.label)
      // A revoked link stays shut, so only open ones are picked, by whoever may revoke.
      expect(pickable(shown[at])).toBe(makes && !row.is_revoked)
      expect(uses).toBe(
        row.max_uses === null ? String(row.redemption_count) : `${row.redemption_count} of ${row.max_uses}`
      )
      const url = screen.queryByRole('textbox', { name: `Link for ${row.label}` }) as HTMLInputElement | null
      if (row.is_revoked) expect(url).toBeNull()
      // The site's own origin, never admin.<domain>: whoever opens it has no account there.
      else {
        fireEvent.focus(url!)
        expect(url!.selectionStart === 0 && url!.selectionEnd === url!.value.length).toBe(true)
        expect(url?.value).toMatch(new RegExp(`^https?://(?!admin\\.)[^/]+/auth/invitation/${row.token}$`))
      }
    })
  })

  test.prop([asker('invitations:issue:public_invitation'), fc.boolean()])(
    'offers the join link form only to whoever may make one',
    async (me, on) => {
      freshDom()
      switches.on = on
      api.me.mockResolvedValue({ data: me })

      expect(await opened(NewJoinLinkPage)).toBe(
        on && (me.is_superuser || me.permissions.length > 0) ? 'shown' : 'not found'
      )
    }
  )

  // Each row of a detail page's panel, as label to value.
  const fields = () =>
    Object.fromEntries(
      [...document.querySelectorAll('.divide-y > div')].map((row) => [
        row.children[0].textContent,
        row.children[1].textContent,
      ])
    )

  test.prop([
    asker('invitations:issue:invitation'),
    fc.boolean(),
    fc.option(invitation, { nil: undefined }),
    fc.boolean(),
  ])(
    'shows one invitation in full to staff and inviters, naming each permission and the groups it may read',
    async (me, on, shown, readable) => {
      freshDom()
      switches.on = on
      api.me.mockResolvedValue({ data: me })
      api.invitation.mockResolvedValue({ data: shown })
      api.permissions.mockResolvedValue({ data: NAMES.map((name) => ({ name, label: `Label of ${name}` })) })
      api.groups.mockResolvedValue({
        data: readable
          ? { results: (shown?.grants_groups ?? []).map((id) => ({ id, name: `Group ${id}` })) }
          : undefined,
      })
      const invites = on && (me.is_superuser || me.permissions.length > 0)
      const sees = shown !== undefined && on && (me.is_staff || invites)

      const page = () => InvitationDetailPage({ params: Promise.resolve({ id: shown?.id ?? 'gone' }) })
      expect(await opened(page)).toBe(sees ? 'shown' : 'not found')
      if (!sees) return
      const said = fields()
      expect(said.Permissions).toBe(shown.grants_permissions.map((name) => `Label of ${name}`).join(' · ') || 'None')
      expect(said.Groups).toBe(
        shown.grants_groups.length
          ? shown.grants_groups.map((id) => (readable ? `Group ${id}` : "A group you can't see")).join(' · ')
          : 'None'
      )
      const rank = shown.grants_is_staff ? 'Staff' : 'Neither staff nor superuser'
      expect(said.Rank).toBe(shown.grants_is_superuser ? 'Superuser' : rank)
      expect(screen.queryByRole('button', { name: 'Withdraw' }) !== null).toBe(invites && shown.status === 'pending')
      expect('Accepted by' in said).toBe(shown.accepted_by !== null)
    }
  )

  test.prop([asker('invitations:issue:public_invitation'), fc.boolean(), fc.option(link, { nil: undefined })])(
    'shows one join link in full to staff and makers, with revoking and deleting as it allows',
    async (me, on, shown) => {
      freshDom()
      switches.on = on
      api.me.mockResolvedValue({ data: me })
      api.joinLink.mockResolvedValue({ data: shown })
      const makes = on && (me.is_superuser || me.permissions.length > 0)
      const sees = shown !== undefined && on && (me.is_staff || makes)

      const page = () => JoinLinkDetailPage({ params: Promise.resolve({ id: shown?.id ?? 'gone' }) })
      expect(await opened(page)).toBe(sees ? 'shown' : 'not found')
      if (!sees) return
      expect(fields().Used).toBe(
        shown.max_uses === null ? String(shown.redemption_count) : `${shown.redemption_count} of ${shown.max_uses}`
      )
      expect(screen.queryByRole('textbox', { name: `Link for ${shown.label}` }) === null).toBe(shown.is_revoked)
      expect(screen.queryByRole('button', { name: 'Revoke' }) !== null).toBe(makes && !shown.is_revoked)
      expect(screen.queryByRole('button', { name: 'Delete' }) !== null).toBe(makes && shown.redemption_count === 0)
    }
  )
})

describe('an invitation, as whoever holds its link sees it', () => {
  const held = fc.option(
    fc.record({
      kind: fc.constantFrom('personal', 'public'),
      email: fc.option(fc.emailAddress(), { nil: null }),
      strict_to_email: fc.boolean(),
      grants_is_staff: fc.boolean(),
      grants_is_superuser: fc.boolean(),
      grants_groups: fc.uniqueArray(word, { maxLength: 2 }),
      grants_permissions: fc.uniqueArray(word, { maxLength: 2 }),
      expires_at: when,
      invited_by: fc.option(word, { nil: null }),
    }),
    { nil: undefined }
  )

  // A link nobody in particular sent, and one somebody did, whatever the draws.
  const ANYBODY = {
    kind: 'public',
    email: null,
    strict_to_email: false,
    grants_is_staff: false,
    grants_is_superuser: false,
    grants_groups: [],
    grants_permissions: [],
    expires_at: null,
    invited_by: null,
  }
  const SAM = { ...ANYBODY, kind: 'personal', invited_by: 'Sam' }
  test.prop([held], { examples: [[ANYBODY], [SAM]] })(
    'says who sent it and on what terms, or that it is gone',
    async (invitation) => {
      freshDom()
      api.invitationByToken.mockResolvedValue({ data: invitation })

      await opened(() => InvitationPage({ params: Promise.resolve({ token: 'tok' }) }))

      if (!invitation) {
        expect(screen.getByText('Invitation unavailable')).toBeTruthy()
        return
      }
      expect(
        screen.getByText(invitation.invited_by ? `${invitation.invited_by} invited you` : "You're invited")
      ).toBeTruthy()
      let rank: string[] = []
      if (invitation.grants_is_superuser) rank = ['Superuser access']
      else if (invitation.grants_is_staff) rank = ['Staff access']
      const gives = [
        ...rank,
        ...invitation.grants_groups.map((name) => `The group ${name}`),
        ...invitation.grants_permissions,
      ]
      expect(screen.queryAllByRole('listitem').map((line) => line.textContent)).toEqual(gives)
      expect(screen.queryByText('You will arrive with:') !== null).toBe(gives.length > 0)
      expect(screen.queryByText(/the address it was sent to/) !== null).toBe(
        invitation.strict_to_email && invitation.email !== null
      )
      expect(screen.queryByText(/works until/) !== null).toBe(invitation.expires_at !== null)
      expect(screen.queryByRole('button', { name: 'Decline' }) !== null).toBe(invitation.kind === 'personal')
    }
  )

  test.prop(
    [fc.boolean(), fc.constantFrom('accept', 'decline'), fc.boolean()],
    // A decline that goes through, which a seed draws only one time in eight.
    { examples: [[true, 'decline', true]] }
  )(
    'accepting leads into signup and declining answers in place, unless the invitation is gone',
    async (declinable, answer, works) => {
      freshDom()
      const sent = vi.fn(async (_request: Request) => json(works ? 204 : 404, {}))
      vi.stubGlobal('fetch', sent)
      render(<InvitationAnswer token="tok" declinable={declinable} />)
      if (answer === 'decline' && !declinable) {
        expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull()
        return
      }

      fireEvent.click(screen.getByRole('button', { name: answer === 'accept' ? 'Accept and sign up' : 'Decline' }))
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(1))
      const request = sent.mock.calls[0][0]
      expect(new URL(request.url).pathname).toBe(
        `/v0/invitation-tokens/tok/${answer === 'accept' ? 'claim' : 'decline'}/`
      )

      if (!works) {
        await waitFor(() => expect(toast.error).toHaveBeenCalled())
        expect(navigation.push).not.toHaveBeenCalled()
      } else if (answer === 'accept') await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/auth/signup'))
      else expect(await screen.findByText('You declined the invitation.')).toBeTruthy()
    }
  )

  test.prop(
    [fc.boolean(), fc.option(fc.emailAddress(), { nil: null }), fc.boolean(), fc.option(word, { nil: null })],
    // The four ways it can turn out, whatever the draws.
    {
      examples: [
        [true, 'new@x.test', true, 'Sam'],
        [true, 'new@x.test', true, null],
        [true, null, true, null],
        [false, 'new@x.test', true, null],
      ],
    }
  )(
    'signup names the address only an invitation bound to one needs, and its sender',
    async (on, email, answered, invited_by) => {
      freshDom()
      switches.on = on
      api.carriedInvitation.mockReset()
      api.carriedInvitation.mockResolvedValue({
        data: answered ? { carried: email !== null, email, invited_by } : undefined,
      })

      const invited = await invitedAs()

      expect(invited).toEqual(on && answered && email ? { email, invited_by } : undefined)
      if (invited) {
        render(await InvitedAsNotice({ invited }))
        const opening = invited_by
          ? `accepting ${invited_by}'s invitation, sent to`
          : 'accepting the invitation sent to'
        expect(document.body.textContent).toContain(`${opening} ${email}.`)
      }
      expect(api.carriedInvitation).toHaveBeenCalledTimes(on ? 1 : 0)
    }
  )
})

describe('the code an invited address is confirmed by', () => {
  const awaited = fc.record({ email: fc.emailAddress(), invited_by: fc.option(word, { nil: null }) })
  const code = fc.stringMatching(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)

  test.prop([awaited, code, fc.constantFrom(200, 400, 409), fc.boolean()], {
    examples: [
      [{ email: 'new@x.test', invited_by: 'Sam' }, 'ABCD-EFGH', 200, true],
      [{ email: 'new@x.test', invited_by: null }, 'ABCD-EFGH', 400, true],
      [{ email: 'new@x.test', invited_by: null }, 'ABCD-EFGH', 400, false],
      [{ email: 'new@x.test', invited_by: null }, 'ABCD-EFGH', 409, true],
    ],
  })('goes in with the right code, and says why with any other', async (whose, typed, status, ofTheCode) => {
    freshDom()
    navigation.push.mockClear()
    vi.stubGlobal('fetch', async () => json(200, { status: 200, data: whose }))
    const known = await awaitedCode()
    expect(known).toEqual(whose)
    const errors = [{ code: 'incorrect_code', message: 'Incorrect code.', ...(ofTheCode && { param: 'key' }) }]
    vi.stubGlobal('fetch', async () => json(status, { status, ...(status === 400 ? { errors } : { data: {} }) }))
    render(await AddressCodeCard({ awaited: whose }))
    expect(document.body.textContent).toContain(`We mailed a code to ${whose.email}.`)

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    if (status === 200) await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/'))
    else if (status === 400) expect(await screen.findByText('Incorrect code.')).toBeTruthy()
    else await waitFor(() => expect(toast.error).toHaveBeenCalled())
  })

  test.prop([awaited, fc.constantFrom(200, 409)])('can be mailed again, while it may', async (whose, status) => {
    freshDom()
    const sent = vi.fn(async (_request: RequestInfo | URL) => json(status, { status }))
    vi.stubGlobal('fetch', sent)
    render(await AddressCodeCard({ awaited: whose }))

    fireEvent.click(screen.getByRole('button', { name: 'Mail me another code' }))

    await waitFor(() => expect(status === 200 ? toast.success : toast.error).toHaveBeenCalled())
  })
})

describe('acting on invitations and links', () => {
  test.prop([fc.uuid(), fc.boolean()])('withdraws an invitation whatever its version', async (id, works) => {
    freshDom()
    const sent = vi.fn(async (_request: Request) => json(works ? 204 : 500, {}))
    vi.stubGlobal('fetch', sent)
    render(<WithdrawInvitationButton id={id} />)

    await confirming(screen.getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
    const request = sent.mock.calls[0][0]
    expect([request.method, new URL(request.url).pathname, request.headers.get('If-Match')]).toEqual([
      'DELETE',
      `/v0/invitations/${id}/`,
      '*',
    ])
    expect(navigation.refresh).toHaveBeenCalledTimes(works ? 1 : 0)
  })

  test.prop(
    [
      fc.uuid(),
      fc.boolean(),
      fc.boolean(),
      fc.constantFrom('Revoke', 'Delete'),
      fc.boolean(),
      fc.option(fc.constant('/join-links'), { nil: undefined }),
    ],
    {
      // Deleted from its own page, and revoked where it stays, whatever the draws.
      examples: [
        ['00000000-0000-4000-8000-000000000001', false, false, 'Delete', true, '/join-links'],
        ['00000000-0000-4000-8000-000000000001', false, false, 'Revoke', true, undefined],
      ],
    }
  )(
    'revokes an open link and deletes an unused one, offering neither otherwise, leaving its page once deleted',
    async (id, used, revoked, act, works, gone) => {
      freshDom()
      const sent = vi.fn(async (_request: Request) => json(works ? 200 : 500, {}))
      vi.stubGlobal('fetch', sent)
      render(<JoinLinkActions id={id} used={used} revoked={revoked} gone={gone} />)
      const offered = act === 'Revoke' ? !revoked : !used
      const button = screen.queryByRole('button', { name: act })
      expect(button !== null).toBe(offered)
      if (!button) return

      await confirming(button)

      await waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
      const request = sent.mock.calls[0][0]
      expect([request.method, new URL(request.url).pathname]).toEqual(
        act === 'Revoke' ? ['POST', `/v0/join-links/${id}/revoke/`] : ['DELETE', `/v0/join-links/${id}/`]
      )
      // A deleted link's own page would find nothing, so it leaves; anything else reads the page again.
      const leaves = works && act === 'Delete' && gone !== undefined
      expect(navigation.push).toHaveBeenCalledTimes(leaves ? 1 : 0)
      expect(navigation.refresh).toHaveBeenCalledTimes(works && !leaves ? 1 : 0)
    }
  )

  test.prop(
    [
      fc.emailAddress(),
      fc.boolean(),
      fc.option(fc.constantFrom('2027-03-04', '2028-11-30'), { nil: null }),
      fc.boolean(),
      fc.boolean(),
      fc.subarray([...NAMES]),
      fc.boolean(),
      fc.boolean(),
      fc.boolean(),
    ],
    {
      // With an expiry and without: a short run can draw only one.
      examples: [
        ['someone@example.test', false, '2027-03-04', false, false, [], false, true, false],
        ['someone@example.test', false, null, false, false, [], false, true, true],
      ],
    }
  )(
    'invites with exactly what was picked, and leaves for the list once sent or shows the link of one that was not',
    async (email, loose, expires, staff, superuser, picked, grouped, works, unsent) => {
      freshDom()
      const link = 'https://example.test/auth/invitation/tok'
      const sent = vi.fn(async (_request: Request) => json(works ? 201 : 400, unsent ? { link } : {}))
      vi.stubGlobal('fetch', sent)
      render(<InviteForm permissions={NAMES.map((name) => ({ name, label: name }))} />)

      fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } })
      if (loose) fireEvent.click(screen.getByRole('checkbox', { name: 'They must sign up with this address' }))
      if (expires) fireEvent.change(screen.getByLabelText('Expires (optional)'), { target: { value: expires } })
      if (staff) fireEvent.click(screen.getByRole('checkbox', { name: /^Staff/ }))
      for (const name of picked) fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(name) }))
      if (grouped) fireEvent.click(screen.getByRole('button', { name: 'pick a group' }))
      // Last: superuser puts what was picked out of reach, and sends it as picked.
      if (superuser) fireEvent.click(screen.getByRole('checkbox', { name: /^Superuser/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

      await waitFor(() => expect(sent).toHaveBeenCalledTimes(1))
      const body = await sent.mock.calls[0][0].json()
      // In whatever order the checklist keeps them.
      expect({ ...body, grants_permissions: [...body.grants_permissions].sort() }).toEqual({
        email,
        strict_to_email: !loose,
        expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
        grants_is_staff: staff || superuser,
        grants_is_superuser: superuser,
        grants_permissions: [...picked].sort(),
        grants_groups: grouped ? ['g2'] : [],
      })
      if (works && unsent) {
        const box = (await screen.findByRole('textbox', { name: `Link for ${email}` })) as HTMLInputElement
        expect(box.value).toBe(link)
        expect(toast.success).not.toHaveBeenCalled()
      } else await waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
      expect(navigation.push.mock.calls).toEqual(works && !unsent ? [['/invitations']] : [])
    }
  )

  test.prop([
    word,
    fc.option(fc.constantFrom('2027-03-04', '2028-11-30'), { nil: null }),
    fc.option(fc.integer({ min: 1, max: 999 }), { nil: null }),
    fc.boolean(),
    fc.boolean(),
  ])('makes a link with exactly the limits given', async (label, expires, maxUses, names, works) => {
    freshDom()
    const sent = vi.fn(async (_request: Request) => json(works ? 201 : 400, {}))
    vi.stubGlobal('fetch', sent)
    render(<JoinLinkForm />)

    fireEvent.change(screen.getByLabelText('Name (only people who manage links see it)'), { target: { value: label } })
    if (expires) fireEvent.change(screen.getByLabelText('Expires (optional)'), { target: { value: expires } })
    if (maxUses)
      fireEvent.change(screen.getByLabelText('Maximum uses (optional)'), { target: { value: String(maxUses) } })
    if (names) fireEvent.click(screen.getByRole('checkbox', { name: 'Show my name to people who open the link' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make link' }))

    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1))
    expect(await sent.mock.calls[0][0].json()).toEqual({
      label,
      expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      max_uses: maxUses,
      names_issuer: names,
    })
    await waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
    expect(navigation.push.mock.calls).toEqual(works ? [['/join-links']] : [])
  })
})
