import type React from 'react'
{% if cookiecutter.__attachments != "excluded" %}
import { AttachmentsBulkActions } from '@/components/app-admin/AttachmentsBulkActions'
{%- endif %}
import { GroupsBulkActions } from '@/components/app-admin/GroupsBulkActions'
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
import { ScheduledTasksBulkActions } from '@/components/app-admin/ScheduledTasksBulkActions'
{%- if cookiecutter.personal_access_tokens != "excluded" %}
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
import { InvitationsBulkActions } from '@/components/app-invitations/InvitationsBulkActions'
import { JoinLinksBulkActions } from '@/components/app-invitations/JoinLinksBulkActions'
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
import { DeliveriesBulkActions } from '@/components/app-webhooks/DeliveriesBulkActions'
{%- endif %}
import { BulkSelection } from '@/components/app/BulkSelection'

import { answering, confirm, picked, sentTo } from '@/__tests__/support/bulk'
import { afterProving, returningFrom } from '@/__tests__/support/proving'
import { eachOf } from '@/lib/bulkAct'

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

type Case = {
  label: string
  actions: React.ReactNode
  name: string
  title: string
  hint: string
  destructive: boolean
  success: string
  failure: string
  // Where acting on `a` and `b` sends, and where the act resumed for `a` alone does.
  sends: string[]
  act: string
  args: unknown
  resumes: string
}

const ALL_TASKS = { a: ['pause', 'run_now'], b: ['pause', 'run_now'] }
const CASES: Case[] = [
  {
    label: 'deactivating people',
    actions: <PeopleBulkActions />,
    name: 'Deactivate',
    title: 'Deactivate the picked people?',
    hint: "They can't sign in until somebody activates them again. Nothing of theirs is deleted.",
    destructive: true,
    success: 'Deactivated.',
    failure: 'Nobody was changed - try again.',
    sends: ['POST /v0/users/set-active/'],
    act: 'people:set-active',
    args: { ids: ['a'], isActive: false },
    resumes: 'POST /v0/users/set-active/',
  },
  {
    label: 'activating people',
    actions: <PeopleBulkActions />,
    name: 'Activate',
    title: 'Activate the picked people?',
    hint: 'They can sign in again.',
    destructive: false,
    success: 'Activated.',
    failure: 'Nobody was changed - try again.',
    sends: ['POST /v0/users/set-active/'],
    act: 'people:set-active',
    args: { ids: ['a'], isActive: true },
    resumes: 'POST /v0/users/set-active/',
  },
  {
    label: "resetting people's two-factor authentication",
    actions: <PeopleBulkActions />,
    name: 'Reset 2FA',
    title: 'Reset two-factor authentication for the picked people?',
    hint: 'This removes their authenticator apps, passkeys and recovery codes. Each is told by email and in their inbox.',
    destructive: true,
    success: 'Two-factor authentication was reset.',
    failure: 'Nobody was changed - try again.',
    sends: ['POST /v0/users/reset-second-factors/'],
    act: 'people:reset-second-factors-picked',
    args: ['a'],
    resumes: 'POST /v0/users/reset-second-factors/',
  },
  {
    label: "deleting people's accounts",
    actions: <PeopleBulkActions deletion="erase" />,
    name: 'Delete accounts',
    title: "Delete the picked people's accounts?",
    hint: "Their accounts and everything in them are deleted now and for good, their history included. This can't be undone.",
    destructive: true,
    success: 'Accounts deleted.',
    failure: 'Nobody was changed - try again.',
    sends: ['POST /v0/users/delete-accounts/'],
    act: 'people:delete-picked',
    args: ['a'],
    resumes: 'POST /v0/users/delete-accounts/',
  },
  {
    label: 'deleting groups',
    actions: <GroupsBulkActions />,
    name: 'Delete',
    title: 'Delete the picked groups?',
    hint: "Their members lose what the groups gave them, unless something else gives it. This can't be undone.",
    destructive: true,
    success: 'Groups deleted.',
    failure: 'No group was deleted - try again.',
    sends: ['POST /v0/groups/delete/'],
    act: 'groups:delete-picked',
    args: ['a'],
    resumes: 'POST /v0/groups/delete/',
  },
  {
    label: 'pausing tasks',
    actions: <ScheduledTasksBulkActions may={ALL_TASKS} />,
    name: 'Pause',
    title: 'Pause the picked tasks?',
    hint: "They don't run until somebody resumes them. Tasks that can't be paused are left as they are.",
    destructive: true,
    success: 'Tasks paused.',
    failure: "Some tasks weren't changed - try again.",
    sends: ['POST /v0/scheduled-tasks/a/pause/', 'POST /v0/scheduled-tasks/b/pause/'],
    act: 'scheduled-tasks:pause-picked',
    args: ['a'],
    resumes: 'POST /v0/scheduled-tasks/a/pause/',
  },
  {
    label: 'resuming tasks',
    actions: <ScheduledTasksBulkActions may={ALL_TASKS} />,
    name: 'Resume',
    title: 'Resume the picked tasks?',
    hint: "They run on their schedules again. Tasks that can't be paused are left as they are.",
    destructive: false,
    success: 'Tasks resumed.',
    failure: "Some tasks weren't changed - try again.",
    sends: ['POST /v0/scheduled-tasks/a/resume/', 'POST /v0/scheduled-tasks/b/resume/'],
    act: 'scheduled-tasks:resume-picked',
    args: ['a'],
    resumes: 'POST /v0/scheduled-tasks/a/resume/',
  },
  {
    label: 'running tasks now',
    actions: <ScheduledTasksBulkActions may={ALL_TASKS} />,
    name: 'Run now',
    title: 'Run the picked tasks now?',
    hint: "Each runs once now, besides its schedule. Tasks that can't be run by hand are left out.",
    destructive: false,
    success: 'Tasks started.',
    failure: "Some tasks weren't changed - try again.",
    sends: ['POST /v0/scheduled-tasks/a/run/', 'POST /v0/scheduled-tasks/b/run/'],
    act: 'scheduled-tasks:run-picked',
    args: ['a'],
    resumes: 'POST /v0/scheduled-tasks/a/run/',
  },
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  {
    label: 'revoking tokens',
    actions: <TokensBulkActions />,
    name: 'Revoke',
    title: 'Revoke the picked tokens?',
    hint: "Anything using them stops working at once. This can't be undone.",
    destructive: true,
    success: 'Revoked.',
    failure: "Couldn't revoke it - try again.",
    sends: ['POST /v0/staff-personal-access-tokens/revoke/'],
    act: 'staff-tokens:revoke-picked',
    args: ['a'],
    resumes: 'POST /v0/staff-personal-access-tokens/revoke/',
  },
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
  {
    label: 'deleting files',
    actions: <AttachmentsBulkActions />,
    name: 'Delete',
    title: 'Delete the picked files?',
    hint: "Nothing shows them any more. They're deleted for good.",
    destructive: true,
    success: 'Files deleted.',
    failure: "Some files weren't deleted - try again.",
    sends: ['DELETE /v0/attachments/a/', 'DELETE /v0/attachments/b/'],
    act: 'attachments:delete-picked',
    args: ['a'],
    resumes: 'DELETE /v0/attachments/a/',
  },
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
  {
    label: 'withdrawing invitations',
    actions: <InvitationsBulkActions />,
    name: 'Withdraw',
    title: 'Withdraw the picked invitations?',
    hint: 'Their links stop working. Whoever got one can be invited again.',
    destructive: true,
    success: 'Invitations withdrawn.',
    failure: 'No invitation was withdrawn - try again.',
    sends: ['POST /v0/invitations/withdraw/'],
    act: 'invitations:withdraw-picked',
    args: ['a'],
    resumes: 'POST /v0/invitations/withdraw/',
  },
  {
    label: 'revoking join links',
    actions: <JoinLinksBulkActions />,
    name: 'Revoke',
    title: 'Revoke the picked join links?',
    hint: "Nobody can sign up through them any more. A revoked link can't be opened again.",
    destructive: true,
    success: 'Join links revoked.',
    failure: 'No link was revoked - try again.',
    sends: ['POST /v0/join-links/revoke/'],
    act: 'join-links:revoke-picked',
    args: ['a'],
    resumes: 'POST /v0/join-links/revoke/',
  },
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
  {
    label: 'sending deliveries again',
    actions: <DeliveriesBulkActions />,
    name: 'Retry',
    title: 'Send the picked deliveries again?',
    hint: 'It goes out again now, with a fresh run of attempts.',
    destructive: false,
    success: 'Deliveries sent again.',
    failure: "Some deliveries weren't sent again - try again.",
    sends: ['POST /v0/staff-webhook-deliveries/a/retry/', 'POST /v0/staff-webhook-deliveries/b/retry/'],
    act: 'webhook-deliveries:retry-picked',
    args: ['a'],
    resumes: 'POST /v0/staff-webhook-deliveries/a/retry/',
  },
{%- endif %}
]

describe.each(CASES)('bulk action: $label', (each) => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('asks first, saying what it does, then acts on every picked row and reads the page again', async () => {
    const fetchMock = answering(200, '{}')
    picked(each.actions)
    expect(screen.getByRole('toolbar').textContent).toContain('2 picked')

    fireEvent.click(screen.getByRole('button', { name: each.name }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: each.title })).toBeTruthy()
    expect(dialog.textContent).toContain(each.hint)
    const go = within(dialog).getByRole('button', { name: each.name })
    expect(go.className).toContain(each.destructive ? 'bg-destructive' : 'bg-primary')
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(go)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(each.success))
    expect(sentTo(fetchMock).sort()).toEqual(each.sends)
    expect(refresh).toHaveBeenCalled()
  })

  it('says nothing was done when it fails, and leaves the page', async () => {
    answering(500, '{}')
    picked(each.actions)

    await confirm(each.name)

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(each.failure))
    expect(refresh).not.toHaveBeenCalled()
  })

  it('acts on the rows picked then, on the way back from proving who is acting', () =>
    afterProving(async (sent) => {
      returningFrom(each.act, each.args, '/admin')
      render(<BulkSelection ids={['a']}>{each.actions}</BulkSelection>)

      const [method, path] = each.resumes.split(' ')
      expect(await sent(method, path)).toBeTruthy()
    }))
})

describe('eachOf', () => {
  const key = 'k' as Parameters<typeof eachOf>[1]
  const answer = (status: number) => ({ response: new Response(null, { status }) })

  it('calls once per id, each under a key of its own, and answers with the first refusal', async () => {
    const call = vi.fn(async (id: string, _each: string) => (id === 'b' ? { error: 'down' } : answer(200)))

    expect(await eachOf(['a', 'b', 'c'], key, call)).toEqual({ error: 'down' })
    expect(call.mock.calls.map(([id, each]) => [id, each])).toEqual([
      ['a', 'k-a'],
      ['b', 'k-b'],
      ['c', 'k-c'],
    ])
  })

  it('answers with the first when every call went through', async () => {
    const first = answer(201)

    expect(await eachOf(['a', 'b'], key, async (id) => (id === 'a' ? first : answer(200)))).toBe(first)
  })

  it('has done nothing, and that went through, when no id is given', async () => {
    const { response } = await eachOf([], key, vi.fn())

    expect(response?.status).toBe(204)
  })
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
