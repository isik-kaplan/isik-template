import { ManageUserForm } from '@/components/app-people/ManageUserForm'

{% if cookiecutter.offline != "excluded" -%}
import { offlineCopy } from '@/__tests__/support/offline'
{% endif -%}
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import {% if cookiecutter.offline != "excluded" %}{ act, render, screen }{% else %}{ render, screen }{% endif %} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
{%- if cookiecutter.offline != "excluded" %}
const offline = vi.hoisted(() => ({ copy: null as unknown }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))
{%- endif %}

const PERMISSIONS = [
  { name: 'users:grant:rights', label: 'Change what other people may do' },
  { name: 'users:manage:user', label: 'Manage people' },
]
const BOB = {
  labellings: [],
  id: 'u1',
  username: 'bob',
  is_active: true,
  is_staff: false,
  is_superuser: false,
  permissions: ['users:manage:user'],
} as unknown as Parameters<typeof ManageUserForm>[0]['user']

// The read's ETag header, which the page hands the form beside the user.
const ETAG = '"7"'

// An answer that left its access unsaid.
const EVE = { id: 'u2', username: 'eve', labellings: [] } as unknown as typeof BOB
const STAFF = { ...BOB, is_staff: true }
const STAFF_SUPERUSER = { ...BOB, is_staff: true, is_superuser: true, is_active: false }

{%- if cookiecutter.offline != "excluded" %}
const LABELLINGS = [
  { label: 'l1', name: 'Partner' },
  { label: 'l2', name: 'Press' },
  { label: 'l3', name: 'VIP' },
]
{%- endif %}

const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('ManageUserForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('starts from their access and what they were granted', () => {
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    expect(screen.getByRole('group', { name: 'Access' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Permissions' })).toBeTruthy()
    expect(box(/May sign in/).checked).toBe(true)
    expect(box(/^Staff/).checked).toBe(false)
    expect(box(/^Superuser/).checked).toBe(false)
    expect(box(/Manage people/).checked).toBe(true)
    expect(box(/Change what other people may do/).checked).toBe(false)
  })

  it('reads an account whose answer left its access unsaid as an ordinary one', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, BOB))
    globalThis.fetch = fetchMock
    render(<ManageUserForm user={EVE} etag={ETAG} permissions={PERMISSIONS} />)

    expect(box(/May sign in/).checked).toBe(true)
    expect(box(/^Staff/).checked).toBe(false)
    expect(box(/^Superuser/).checked).toBe(false)
    expect(box(/Manage people/).checked).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    // Its access untouched, so none of it is named, which would ask for a proof.
    expect(await request.json()).toEqual({ labels: [] })
  })

  it('takes labels off and puts others on, a superuser too, where there are any to put', async () => {
    const sent = vi.fn(async (request: Request) =>
      new URL(request.url).pathname === '/v0/labels/'
        ? jsonResponse(200, { total_pages: 1, results: [{ id: 'l2', slug: 'press', name: 'Press' }] })
        : jsonResponse(200, BOB)
    )
    globalThis.fetch = sent as unknown as typeof fetch
    const labelled = { ...STAFF_SUPERUSER, labellings: [{ label: 'l1', name: 'Partner' }] } as unknown as typeof BOB
    const { unmount } = render(<ManageUserForm user={labelled} etag={ETAG} permissions={PERMISSIONS} />)
    expect(screen.queryByRole('list', { name: 'Labels' })).toBeNull()
    unmount()
    render(<ManageUserForm user={labelled} etag={ETAG} permissions={PERMISSIONS} mayLabel />)

    await userEvent.click(screen.getByRole('button', { name: 'Take off Partner' }))
    const picker = screen.getByRole('combobox', { name: 'Labels' }) as HTMLInputElement
    expect(picker.value).toBe('Add a label')
    await userEvent.click(picker)
    await userEvent.click(await screen.findByRole('option', { name: 'Press' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const saved = sent.mock.calls.map(([request]) => request).find((request) => request.method === 'PATCH')!
    expect(await saved.json()).toEqual({ labels: ['l2'] })
  })

{%- if cookiecutter.offline != "excluded" %}
  describe('with nothing answering', () => {
    beforeEach(() => {
      globalThis.fetch = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
    })

    it('leaves labels alone on the device, named, and reads the page again once they were sent', async () => {
      const { copy, on, patched } = await offlineCopy()
      offline.copy = copy
      const labelled = { ...BOB, labels: ['l1', 'l2'], labellings: LABELLINGS } as unknown as typeof BOB
      render(<ManageUserForm user={labelled} etag={ETAG} permissions={PERMISSIONS} mayLabel />)
      await userEvent.click(screen.getByRole('button', { name: 'Take off Partner' }))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(toast.info).toHaveBeenCalledExactlyOnceWith("Waiting: takes effect when you're online")
      expect(await copy.pendingEntries()).toMatchObject([
        { model: 'users', id: 'u1', body: { labels: ['l2', 'l3'] }, etag: ETAG, label: 'Labels of bob: Press, VIP' },
      ])
      expect(refresh).not.toHaveBeenCalled()

      on.line = true
      await act(() => copy.sync())
      await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
      expect(patched).toEqual([{ path: '/v0/users/u1/', body: { labels: ['l2', 'l3'] }, version: ETAG }])
      copy.close()
      offline.copy = null
    })

    it('never leaves what somebody may do to be sent later', async () => {
      const { copy } = await offlineCopy()
      offline.copy = copy
      render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)
      await userEvent.click(box(/^Staff/))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(toast.error).toHaveBeenCalledOnce()
      expect(await copy.pendingEntries()).toEqual([])
      copy.close()
      offline.copy = null
    })
  })

{%- endif %}

  it('names the ranks as the API does', () => {
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)
    expect([box(/^Staff/).name, box(/^Superuser/).name]).toEqual(['is_staff', 'is_superuser'])
  })

  it('starts a staff member as one, who is no superuser', () => {
    render(<ManageUserForm user={STAFF} etag={ETAG} permissions={PERMISSIONS} />)

    expect([box(/^Staff/).checked, box(/^Superuser/).checked]).toEqual([true, false])
  })

  it('starts a staff superuser as one', () => {
    render(<ManageUserForm user={STAFF_SUPERUSER} etag={ETAG} permissions={PERMISSIONS} />)

    expect(box(/May sign in/).checked).toBe(false)
    expect(box(/^Staff/).checked).toBe(true)
    expect(box(/^Superuser/).checked).toBe(true)
  })

  it('locks staff on and the rights out of reach while superuser is on, and frees them when it goes off', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, BOB))
    globalThis.fetch = fetchMock
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)
    const rights = () => box(/Change what other people may do/)

    expect([box(/^Staff/).checked, box(/^Staff/).disabled, rights().matches(':disabled')]).toEqual([
      false,
      false,
      false,
    ])
    expect(screen.queryByText("A superuser may do everything already, so these don't apply while it's on.")).toBeNull()
    await userEvent.click(box(/^Superuser/))
    expect([box(/^Staff/).checked, box(/^Staff/).disabled, rights().matches(':disabled')]).toEqual([true, true, true])
    // Superuser itself stays in reach, to be turned off again.
    expect(box(/^Superuser/).disabled).toBe(false)
    expect(screen.getByText("A superuser may do everything already, so these don't apply while it's on.")).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    // Staff was never turned on by hand, but a superuser is staff.
    expect(await (fetchMock.mock.calls[0] as unknown as [Request])[0].json()).toMatchObject({
      is_staff: true,
      is_superuser: true,
    })

    await userEvent.click(box(/^Superuser/))
    expect([box(/^Staff/).checked, box(/^Staff/).disabled, rights().matches(':disabled')]).toEqual([
      false,
      false,
      false,
    ])
    expect(screen.queryByText("A superuser may do everything already, so these don't apply while it's on.")).toBeNull()
  })

  it('reads a person with no staff flag as not staff', () => {
    const unsaid = { ...BOB, is_staff: undefined } as never
    render(<ManageUserForm user={unsaid} etag={ETAG} permissions={PERMISSIONS} />)

    expect(box(/^Staff/).checked).toBe(false)
  })

  it('sends a person with no permissions said as having none', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, BOB))
    globalThis.fetch = fetchMock
    const unsaid = { ...BOB, permissions: undefined } as never
    render(<ManageUserForm user={unsaid} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(box(/May sign in/))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (fetchMock.mock.calls[0] as unknown as [Request])[0].json()).toMatchObject({ permissions: [] })
  })

  it('sends a person with no staff flag as not staff', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, BOB))
    globalThis.fetch = fetchMock
    const unsaid = { ...BOB, is_staff: undefined } as never
    render(<ManageUserForm user={unsaid} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(box(/May sign in/))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await (fetchMock.mock.calls[0] as unknown as [Request])[0].json()).toMatchObject({ is_staff: false })
  })

  it('saves every flag and the permissions together, then reads the page again', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, BOB))
    globalThis.fetch = fetchMock
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(box(/May sign in/))
    await userEvent.click(box(/^Staff/))
    await userEvent.click(box(/Change what other people may do/))
    await userEvent.click(box(/^Superuser/))
    // Staff turned off comes back on with superuser, and the permissions stay as they are, out of reach.
    expect([box(/^Staff/).checked, box(/^Staff/).disabled]).toEqual([true, true])
    // Through its fieldset, which the element's own disabled property doesn't say.
    expect(box(/Change what other people may do/).matches(':disabled')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const [request] = fetchMock.mock.calls[0] as unknown as [Request]
    expect(request.method).toBe('PATCH')
    expect(new URL(request.url).pathname).toBe('/v0/users/u1/')
    // Against the version this page showed, so a change made since is not overwritten.
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({
      is_active: false,
      is_staff: true,
      is_superuser: true,
      permissions: ['users:grant:rights', 'users:manage:user'],
      groups: [],
      labels: [],
    })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('shows them as they are now when somebody else changed them since the page loaded', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(412, { detail: 'Changed.', code: 'precondition_failed', current: BOB })
    )
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(toast.error).toHaveBeenCalledWith('Someone else changed this since you opened it. Review their changes.')
    expect(toast.success).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
  })

  it('says why the backend would not let it be saved', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(403, { detail: 'You cannot change what other people may do.' }))
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(toast.error).toHaveBeenCalledWith('You cannot change what other people may do.')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('says so in its own words when saving fails with nothing to show', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 500 }))
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(toast.error).toHaveBeenCalledWith('Could not save their account.')
  })

  it('holds the button while saving', async () => {
    globalThis.fetch = vi.fn(() => new Promise<Response>(() => {}))
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows no group they are in when they are in none', () => {
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

    expect(screen.getByRole('list', { name: 'Groups' }).children).toHaveLength(0)
  })

  it('takes them out of a group and puts them in one found by searching, saved with the rest', async () => {
    const fetchMock = vi.fn(async (request: Request) =>
      new URL(request.url).pathname === '/v0/groups/'
        ? jsonResponse(200, { count: 1, total_pages: 1, results: [{ id: 'g2', name: 'support' }] })
        : jsonResponse(200, BOB)
    )
    globalThis.fetch = fetchMock as never
    const groups = [
      { value: 'g1', label: 'ops' },
      { value: 'g3', label: 'billing' },
    ]
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} groups={groups} />)

    await userEvent.click(screen.getByRole('button', { name: 'Take out of ops' }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Groups' }))
    await userEvent.click(await screen.findByRole('option', { name: 'support' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const saved = fetchMock.mock.calls.map(([request]) => request).find((request) => request.method === 'PATCH')!
    // Leaving one keeps the others.
    expect((await saved.json()).groups).toEqual(['g3', 'g2'])
  })

  it('offers a group by searching, saying where the search stands', async () => {
    const answers: ((response: Response) => void)[] = []
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve))) as never
    render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)
    const search = screen.getByRole('combobox', { name: 'Groups' }) as HTMLInputElement
    expect([search.value, search.placeholder]).toEqual(['Add to a group', 'Type to search'])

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

describe('ManageUserForm on the way back from proving who is changing them', () => {
  it('saves what was asked, against the version shown then', () =>
    afterProving(async (sent) => {
      const changes = {
        is_active: false,
        is_staff: false,
        is_superuser: false,
        permissions: [],
        groups: [],
        labels: [],
      }
      returningFrom('people:save', { changes, version: '"6"' }, '/people/u1')
      render(<ManageUserForm user={BOB} etag={ETAG} permissions={PERMISSIONS} />)

      const request = await sent('PATCH', '/v0/users/u1/')
      expect([await request.json(), request.headers.get('If-Match')]).toEqual([changes, '"6"'])
    }, BOB))
})
