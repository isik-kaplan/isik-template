import type { ReactNode } from 'react'
{% if cookiecutter.__attachments != "excluded" %}
import { AttachmentsBulkActions } from '@/components/app-admin/AttachmentsBulkActions'
{%- endif %}
import { GroupsBulkActions } from '@/components/app-admin/GroupsBulkActions'
import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
import { ScheduledTasksBulkActions } from '@/components/app-admin/ScheduledTasksBulkActions'
{%- if cookiecutter.invitations != "excluded" %}
import { InvitationsBulkActions } from '@/components/app-invitations/InvitationsBulkActions'
import { JoinLinksBulkActions } from '@/components/app-invitations/JoinLinksBulkActions'
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
import { DeliveriesBulkActions } from '@/components/app-webhooks/DeliveriesBulkActions'
{%- endif %}
import { BulkSelection, RowBox } from '@/components/app/BulkSelection'

import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

type Act = 'pause' | 'run_now'

// What each bulk action sends: one request for them all, or, with no bulk endpoint, one per id it applies to.
type Case = {
  label: string
  shown: (may: Record<string, Act[]>) => ReactNode
  bulk?: string
  each?: Act
}

const CASES: Case[] = [
  { label: 'Reset 2FA', shown: () => <PeopleBulkActions />, bulk: '/v0/users/reset-second-factors/' },
  { label: 'Delete accounts', shown: () => <PeopleBulkActions deletion="erase" />, bulk: '/v0/users/delete-accounts/' },
  {
    label: 'Delete accounts',
    shown: () => <PeopleBulkActions deletion="anonymize" />,
    bulk: '/v0/users/delete-accounts/',
  },
  { label: 'Delete', shown: () => <GroupsBulkActions />, bulk: '/v0/groups/delete/' },
  { label: 'Pause', shown: (may) => <ScheduledTasksBulkActions may={may} />, each: 'pause' },
  { label: 'Resume', shown: (may) => <ScheduledTasksBulkActions may={may} />, each: 'pause' },
  { label: 'Run now', shown: (may) => <ScheduledTasksBulkActions may={may} />, each: 'run_now' },
{%- if cookiecutter.__attachments != "excluded" %}
  { label: 'Delete', shown: () => <AttachmentsBulkActions /> },
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
  { label: 'Withdraw', shown: () => <InvitationsBulkActions />, bulk: '/v0/invitations/withdraw/' },
  { label: 'Revoke', shown: () => <JoinLinksBulkActions />, bulk: '/v0/join-links/revoke/' },
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
  { label: 'Retry', shown: () => <DeliveriesBulkActions /> },
{%- endif %}
]

const answering = (ok: boolean) => {
  const sent = vi.fn(async () =>
    ok ? new Response('{}', { status: 200 }) : new Response('{"detail": "No."}', { status: 400 })
  )
  vi.stubGlobal('fetch', sent)
  return sent
}

// Every action in turn rather than one drawn, so no run can leave one out.
describe.each(CASES)('bulk action $label', (action) => {
  test.prop([
    fc.uniqueArray(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), { minLength: 1, maxLength: 3 }),
    fc.array(fc.subarray<Act>(['pause', 'run_now']), { minLength: 3, maxLength: 3 }),
    fc.boolean(),
  ])(
    'sends what was picked once confirmed, then says how it went and reads the page again only if it went',
    async (ids, acts, ok) => {
      freshDom()
      const sent = answering(ok)
      const may = Object.fromEntries(ids.map((id, at) => [id, acts[at]]))
      render(
        <BulkSelection ids={ids}>
          {action.shown(may)}
          {ids.map((id) => (
            <RowBox key={id} id={id} label={`Pick ${id}`} />
          ))}
        </BulkSelection>
      )
      for (const id of ids) fireEvent.click(screen.getByRole('checkbox', { name: `Pick ${id}` }))
      fireEvent.click(screen.getByRole('button', { name: action.label }))
      // Nothing is sent before the dialog's own button.
      expect(sent).not.toHaveBeenCalled()
      fireEvent.click(screen.getAllByRole('button', { name: action.label }).at(-1)!)

      const reached = action.bulk ? ids : ids.filter((id) => !action.each || may[id].includes(action.each))
      const went = (action.bulk !== undefined || reached.length > 0 ? ok : true) as boolean
      await vi.waitFor(() => expect(went ? toast.success : toast.error).toHaveBeenCalled())
      const requests = calls(sent).map(([request]) => request as Request)
      if (action.bulk) {
        expect(requests.map((request) => [request.method, new URL(request.url).pathname])).toEqual([
          ['POST', action.bulk],
        ])
        expect(await requests[0].json()).toEqual({ ids })
      } else {
        // One call apiece, each under a key of its own so a retry repeats none of the others.
        expect(requests).toHaveLength(reached.length)
        reached.forEach((id) =>
          expect(requests.some((request) => new URL(request.url).pathname.split('/').includes(id))).toBe(true)
        )
        expect(new Set(requests.map((request) => request.headers.get('Idempotency-Key'))).size).toBe(reached.length)
      }
      expect(navigation.refresh).toHaveBeenCalledTimes(went ? 1 : 0)
    }
  )
})
