import { GroupsBulkActions } from '@/components/app-admin/GroupsBulkActions'
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
import { ScheduledTasksBulkActions } from '@/components/app-admin/ScheduledTasksBulkActions'
{%- if cookiecutter.personal_access_tokens != "excluded" %}
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
{%- endif %}
import { BulkSelection } from '@/components/app/BulkSelection'

import { answering, confirm, picked, sentTo } from '@/__tests__/support/bulk'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const originalFetch = globalThis.fetch

describe('bulk actions', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    ['Deactivate', false, 'Deactivated.'],
    ['Activate', true, 'Activated.'],
  ])('%s the picked people under a key, then reads the page again', async (name, isActive, said) => {
    const fetchMock = answering(200)
    picked(<PeopleBulkActions />)
    expect(screen.getByRole('toolbar').textContent).toContain('2 picked')

    await confirm(name)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(said))
    const request = fetchMock.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/set-active/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(JSON.parse(await request.text())).toEqual({ ids: ['a', 'b'], is_active: isActive })
    expect(refresh).toHaveBeenCalled()
  })

  it.each([
    ['Deactivate', 'Deactivate the picked people?', 'Nothing of theirs is deleted.', 'bg-destructive'],
    ['Activate', 'Activate the picked people?', 'They can sign in again.', 'bg-primary'],
  ])('asks before it does: %s', (name, title, hint, look) => {
    answering(200)
    picked(<PeopleBulkActions />)

    fireEvent.click(screen.getByRole('button', { name }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: title })).toBeTruthy()
    expect(dialog.textContent).toContain(hint)
    expect(dialog.textContent).toContain('2 picked')
    expect(within(dialog).getByRole('button', { name }).className).toContain(look)
  })

  it('asks again under a new key when the other change follows a failed one', async () => {
    const fetchMock = answering(500, '{}')
    picked(<PeopleBulkActions />)

    await confirm('Deactivate')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Nobody was changed - try again.'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick a' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick b' }))
    await confirm('Activate')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const [first, second] = fetchMock.mock.calls.map(([request]) => (request as Request).headers.get('Idempotency-Key'))
    expect(second).not.toBe(first)
  })

  it("resets the picked people's two-factor authentication at once", async () => {
    const fetchMock = answering(204, null)
    picked(<PeopleBulkActions />)

    await confirm('Reset 2FA')

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Two-factor authentication was reset.'))
    expect(sentTo(fetchMock)).toEqual(['POST /v0/users/reset-second-factors/'])
    expect(JSON.parse(await (fetchMock.mock.calls[0][0] as Request).text())).toEqual({ ids: ['a', 'b'] })
    expect(refresh).toHaveBeenCalled()
  })

  it('offers no deleting when the page could not say how it would delete', () => {
    answering(204, null)
    picked(<PeopleBulkActions />)

    expect(screen.queryByRole('button', { name: 'Delete accounts' })).toBeNull()
  })

  it.each([
    ['erase', 'their history included'],
    ['anonymize', 'under nameless accounts'],
  ] as const)("deletes the picked people's accounts, saying first what deleting does (%s)", async (mode, said) => {
    const fetchMock = answering(204, null)
    picked(<PeopleBulkActions deletion={mode} />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete accounts' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: "Delete the picked people's accounts?" })).toBeTruthy()
    expect(dialog.textContent).toContain(said)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete accounts' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Accounts deleted.'))
    expect(sentTo(fetchMock)).toEqual(['POST /v0/users/delete-accounts/'])
  })

  it('deletes the picked groups at once', async () => {
    const fetchMock = answering(204, null)
    picked(<GroupsBulkActions />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('dialog').textContent).toContain('Their members lose what the groups gave them')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Groups deleted.'))
    expect(sentTo(fetchMock)).toEqual(['POST /v0/groups/delete/'])
    expect(JSON.parse(await (fetchMock.mock.calls[0][0] as Request).text())).toEqual({ ids: ['a', 'b'] })
  })

  it('says no group was deleted when that fails', async () => {
    answering(500, '{}')
    picked(<GroupsBulkActions />)

    await confirm('Delete')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No group was deleted - try again.'))
  })

  it.each([
    ['Pause', 'pause', 'Tasks paused.'],
    ['Resume', 'resume', 'Tasks resumed.'],
    ['Run now', 'run', 'Tasks started.'],
  ])('%s: each picked task its declaration lets, one call each under its own key', async (name, path, said) => {
    const fetchMock = answering(200, '{}')
    // `a` may be paused and run now; `b` may neither.
    const may = { a: ['pause', 'run_now'], b: ['reschedule'] }
    picked(<ScheduledTasksBulkActions may={may} />)

    await confirm(name)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(said))
    expect(sentTo(fetchMock)).toEqual([`POST /v0/scheduled-tasks/a/${path}/`])
    expect(refresh).toHaveBeenCalled()
  })

  it('runs every picked task and says so when one of them is refused', async () => {
    const fetchMock = vi.fn(
      async (request: RequestInfo | URL) =>
        new Response('{}', { status: new URL((request as Request).url).pathname.includes('/b/') ? 400 : 200 })
    )
    globalThis.fetch = fetchMock
    const may = { a: ['run_now'], b: ['run_now'] }
    picked(<ScheduledTasksBulkActions may={may} />)

    await confirm('Run now')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Some tasks weren't changed - try again."))
    expect(sentTo(fetchMock as never).sort()).toEqual([
      'POST /v0/scheduled-tasks/a/run/',
      'POST /v0/scheduled-tasks/b/run/',
    ])
    const keys = fetchMock.mock.calls.map(([request]) => (request as Request).headers.get('Idempotency-Key'))
    expect(new Set(keys).size).toBe(2)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('has nothing to do for picked tasks no action reaches, and says it is done', async () => {
    const fetchMock = answering(200, '{}')
    const none = {}
    picked(<ScheduledTasksBulkActions may={none} />)

    await confirm('Pause')

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Tasks paused.'))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('says nobody was changed when that fails', async () => {
    answering(400, '{"detail": "No."}')
    picked(<PeopleBulkActions />)

    await confirm('Deactivate')

    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(refresh).not.toHaveBeenCalled()
  })
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('revokes the picked tokens at once', async () => {
    const fetchMock = answering(204, null)
    picked(<TokensBulkActions />)
    expect(screen.getByRole('toolbar').textContent).toContain('2 picked')

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Revoke the picked tokens?' })).toBeTruthy()
    expect(dialog.textContent).toContain("Anything using them stops working at once. This can't be undone.")
    const revoke = within(dialog).getByRole('button', { name: 'Revoke' })
    expect(revoke.className).toContain('bg-destructive')
    fireEvent.click(revoke)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Revoked.'))
    expect(refresh).toHaveBeenCalled()
    const request = fetchMock.mock.calls[0][0] as Request
    expect(new URL(request.url).pathname).toBe('/v0/staff-personal-access-tokens/revoke/')
    expect(JSON.parse(await request.text())).toEqual({ ids: ['a', 'b'] })
  })

  it('says the tokens could not be revoked when that fails', async () => {
    answering(500, '{}')
    picked(<TokensBulkActions />)

    await confirm('Revoke')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't revoke it - try again."))
  })
{%- endif %}
})

describe('bulk actions on the way back from proving who is acting', () => {
  it('lets the people picked then sign in, or stops them', () =>
    afterProving(async (sent) => {
      returningFrom('people:set-active', { ids: ['a'], isActive: false }, '/people')
      render(
        <BulkSelection ids={['a']}>
          <PeopleBulkActions />
        </BulkSelection>
      )

      expect(await (await sent('POST', '/v0/users/set-active/')).json()).toMatchObject({ ids: ['a'], is_active: false })
    }))

  it.each([
    ['people:reset-second-factors-picked', '/v0/users/reset-second-factors/'],
    ['people:delete-picked', '/v0/users/delete-accounts/'],
  ])('%s: acts on the people picked then', (name, path) =>
    afterProving(async (sent) => {
      returningFrom(name, ['a'], '/people')
      render(
        <BulkSelection ids={['a']}>
          <PeopleBulkActions deletion="erase" />
        </BulkSelection>
      )

      expect(await (await sent('POST', path)).json()).toEqual({ ids: ['a'] })
    })
  )

  it('deletes the groups picked then', () =>
    afterProving(async (sent) => {
      returningFrom('groups:delete-picked', ['a'], '/groups')
      render(
        <BulkSelection ids={['a']}>
          <GroupsBulkActions />
        </BulkSelection>
      )

      expect(await (await sent('POST', '/v0/groups/delete/')).json()).toEqual({ ids: ['a'] })
    }))
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('revokes the tokens picked then', () =>
    afterProving(async (sent) => {
      returningFrom('staff-tokens:revoke-picked', ['a', 'b'], '/tokens')
      render(
        <BulkSelection ids={['a', 'b']}>
          <TokensBulkActions />
        </BulkSelection>
      )

      expect(JSON.stringify(await (await sent('POST', '/v0/staff-personal-access-tokens/revoke/')).json())).toContain(
        '"b"'
      )
    }))
{%- endif %}
})
