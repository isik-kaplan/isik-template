import { InviteForm } from '@/components/app-invitations/InviteForm'
import { JoinLinkForm } from '@/components/app-invitations/JoinLinkForm'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const PERMISSIONS = [
  { name: 'users:grant:rights', label: 'Change what other people may do' },
  { name: 'users:manage:user', label: 'Manage people' },
]

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const originalFetch = globalThis.fetch
let fetchMock: ReturnType<typeof vi.fn>
function answering(status: number, body: unknown = {}) {
  fetchMock = vi.fn(async (request: Request) =>
    new URL(request.url).pathname === '/v0/groups/'
      ? jsonResponse(200, { count: 1, total_pages: 1, results: [{ id: 'g2', name: 'support' }] })
      : jsonResponse(status, body)
  )
  globalThis.fetch = fetchMock as never
}
const posted = () =>
  (fetchMock.mock.calls.map(([request]) => request) as Request[]).find((request) => request.method === 'POST')!

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('InviteForm', () => {
  it('asks for nothing beyond an address by default, bound to that address', async () => {
    answering(201)
    render(<InviteForm permissions={PERMISSIONS} />)

    await userEvent.type(screen.getByLabelText('Email address'), 'new@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

    const request = posted()
    expect(new URL(request.url).pathname).toBe('/v0/invitations/')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({
      email: 'new@example.test',
      strict_to_email: true,
      expires_at: null,
      grants_is_staff: false,
      grants_is_superuser: false,
      grants_permissions: [],
      grants_groups: [],
    })
    expect(toast.success).toHaveBeenCalledWith('Invitation sent to new@example.test.')
    expect(push).toHaveBeenCalledWith('/invitations')
    // Leaving for the list, so the form can't be sent twice meanwhile.
    expect((screen.getByRole('button', { name: 'Send invitation' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('locks staff on and the rights out of reach while superuser is on, and frees them when it goes off', async () => {
    render(<InviteForm permissions={PERMISSIONS} />)
    const staff = () => screen.getByRole('checkbox', { name: /^Staff/ }) as HTMLInputElement
    const superuser = () => screen.getByRole('checkbox', { name: /^Superuser/ }) as HTMLInputElement
    const rights = () => screen.getByRole('checkbox', { name: /Manage people/ })

    expect([staff().name, superuser().name]).toEqual(['grants_is_staff', 'grants_is_superuser'])
    expect([staff().checked, staff().disabled, rights().matches(':disabled')]).toEqual([false, false, false])
    await userEvent.click(superuser())
    expect([staff().checked, staff().disabled, rights().matches(':disabled')]).toEqual([true, true, true])
    expect(superuser().disabled).toBe(false)
    expect(screen.getByText("A superuser may do everything already, so these don't apply while it's on.")).toBeTruthy()
    await userEvent.click(superuser())
    expect([staff().checked, staff().disabled, rights().matches(':disabled')]).toEqual([false, false, false])
    expect(screen.queryByText("A superuser may do everything already, so these don't apply while it's on.")).toBeNull()
  })

  it('carries what is picked, until the end of the day it expires on', async () => {
    answering(201)
    render(<InviteForm permissions={PERMISSIONS} />)

    await userEvent.type(screen.getByLabelText('Email address'), 'new@example.test')
    await userEvent.click(screen.getByRole('checkbox', { name: 'They must sign up with this address' }))
    await userEvent.type(screen.getByLabelText('Expires (optional)'), '2027-03-04')
    await userEvent.click(screen.getByRole('checkbox', { name: /Manage people/ }))
    const search = screen.getByRole('combobox', { name: 'Groups' }) as HTMLInputElement
    expect([search.value, search.placeholder]).toEqual(['Add to a group', 'Type to search'])
    await userEvent.click(search)
    await userEvent.click(await screen.findByRole('option', { name: 'support' }))
    expect(screen.getByRole('button', { name: 'Take out of support' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Access' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Permissions' })).toBeTruthy()
    await userEvent.click(screen.getByRole('checkbox', { name: /^Superuser/ }))
    // Staff comes with it; what was picked stays, out of reach, and is sent as picked.
    const staff = screen.getByRole('checkbox', { name: /^Staff/ }) as HTMLInputElement
    expect([staff.checked, staff.disabled]).toEqual([true, true])
    expect(screen.getByText("A superuser may do everything already, so these don't apply while it's on.")).toBeTruthy()
    // Through its fieldset, which the element's own disabled property doesn't say.
    expect(screen.getByRole('checkbox', { name: /Manage people/ }).matches(':disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Take out of support' }).matches(':disabled')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

    expect(await posted().json()).toEqual({
      email: 'new@example.test',
      strict_to_email: false,
      expires_at: new Date('2027-03-04T23:59:59').toISOString(),
      grants_is_staff: true,
      grants_is_superuser: true,
      grants_permissions: ['users:manage:user'],
      grants_groups: ['g2'],
    })
  })

  it('stays put and says so when refused', async () => {
    answering(500)
    render(<InviteForm permissions={PERMISSIONS} />)

    await userEvent.type(screen.getByLabelText('Email address'), 'new@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't send the invitation.")
    expect(push).not.toHaveBeenCalled()
  })
})

describe('InviteForm, where no mail is sent', () => {
  it('shows the link to copy, once, and says nothing was sent', async () => {
    const link = 'https://example.test/auth/invitation/tok'
    answering(201, { link })
    render(<InviteForm permissions={PERMISSIONS} />)

    await userEvent.type(screen.getByLabelText('Email address'), 'new@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

    const box = (await screen.findByRole('textbox', { name: 'Link for new@example.test' })) as HTMLInputElement
    expect([box.value, box.readOnly]).toEqual([link, true])
    expect(screen.getByRole('heading', { name: 'No email was sent to new@example.test' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(
      "No email was sent to new@example.testThis server doesn't deliver email. Copy the link and send it yourself: " +
        'it is shown this once. If it is lost, withdraw the invitation and make another.'
    )
    expect(screen.getByRole('link', { name: 'Back to invitations' }).getAttribute('href')).toBe('/invitations')
    expect(screen.queryByRole('button', { name: 'Send invitation' })).toBeNull()
    expect(toast.success).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('goes on to the list when the answer says nothing at all', async () => {
    const nothing = new Response(null, { status: 201, headers: { 'Content-Length': '0' } })
    globalThis.fetch = vi.fn(async () => nothing) as never
    render(<InviteForm permissions={PERMISSIONS} />)

    await userEvent.type(screen.getByLabelText('Email address'), 'new@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))

    expect(push).toHaveBeenCalledWith('/invitations')
  })
})

describe('InviteForm, finding a group', () => {
  it('says where the search stands', async () => {
    const answers: ((response: Response) => void)[] = []
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve))) as never
    render(<InviteForm permissions={PERMISSIONS} />)
    const search = screen.getByRole('combobox', { name: 'Groups' })

    await userEvent.click(search)
    expect(await screen.findByText('Searching...')).toBeTruthy()
    answers.shift()!(jsonResponse(200, { count: 0, total_pages: 1, results: [] }))
    expect(await screen.findByText('Nothing matches.')).toBeTruthy()

    await userEvent.type(search, 's')
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    answers.shift()!(jsonResponse(200, { count: 2, total_pages: 2, results: [{ id: 'g2', name: 'support' }] }))
    expect(await screen.findByRole('button', { name: 'Show more' })).toBeTruthy()
  })
})

describe('JoinLinkForm', () => {
  it('makes an unlimited link that names nobody, by default', async () => {
    answering(201, { token: 'tok', invitation: {} })
    render(<JoinLinkForm />)

    await userEvent.type(screen.getByLabelText('Name (only people who manage links see it)'), 'Onboarding')
    await userEvent.click(screen.getByRole('button', { name: 'Make link' }))

    const request = posted()
    expect(new URL(request.url).pathname).toBe('/v0/join-links/')
    expect(await request.json()).toEqual({ label: 'Onboarding', expires_at: null, max_uses: null, names_issuer: false })
    expect(toast.success).toHaveBeenCalledWith('Join link made.')
    expect(push).toHaveBeenCalledWith('/join-links')
    expect((screen.getByRole('button', { name: 'Make link' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('carries its limits and the maker name when asked', async () => {
    answering(201, { token: 'tok', invitation: {} })
    render(<JoinLinkForm />)

    await userEvent.type(screen.getByLabelText('Name (only people who manage links see it)'), 'Event')
    await userEvent.type(screen.getByLabelText('Expires (optional)'), '2027-03-04')
    await userEvent.type(screen.getByLabelText('Maximum uses (optional)'), '25')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show my name to people who open the link' }))
    await userEvent.click(screen.getByRole('button', { name: 'Make link' }))

    expect(await posted().json()).toEqual({
      label: 'Event',
      expires_at: new Date('2027-03-04T23:59:59').toISOString(),
      max_uses: 25,
      names_issuer: true,
    })
  })

  it('stays put and says so when refused', async () => {
    answering(500)
    render(<JoinLinkForm />)

    await userEvent.type(screen.getByLabelText('Name (only people who manage links see it)'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Make link' }))

    expect(toast.error).toHaveBeenCalledWith("Couldn't make the join link.")
    expect(push).not.toHaveBeenCalled()
  })
})

describe('InviteForm on the way back from proving who is inviting', () => {
  it('sends the invitation as it was asked, and goes to the list', () =>
    afterProving(async (sent) => {
      const asked = {
        email: 'new@example.test',
        strict_to_email: true,
        expires_at: null,
        grants_is_staff: false,
        grants_is_superuser: false,
        grants_permissions: [],
        grants_groups: [],
      }
      returningFrom('invitations:send', asked, '/invitations/new')
      render(<InviteForm permissions={PERMISSIONS} />)

      expect(await (await sent('POST', '/v0/invitations/')).json()).toEqual(asked)
      await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/invitations'))
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('new@example.test'))
    }))
})
