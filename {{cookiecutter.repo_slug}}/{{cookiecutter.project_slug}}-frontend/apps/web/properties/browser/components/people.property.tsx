import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
{% if cookiecutter.oauth_provider != "excluded" -%}
import { DeviceConsent } from '@/components/app-device/DeviceConsent'
{% endif -%}
import { ManageUserForm } from '@/components/app-people/ManageUserForm'
import { BulkSelection, RowBox } from '@/components/app/BulkSelection'

import { address } from '../../support/arbitraries'
import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

const FLAGS = ['is_active', 'is_staff', 'is_superuser'] as const
const permissions = fc
  .uniqueArray(
    fc.record({ name: fc.stringMatching(/^[a-z]{2,5}:[a-z]{2,5}$/), label: fc.stringMatching(/^[A-Z][a-z]{2,8}$/) }),
    { selector: (scope) => scope.name, maxLength: 3 }
  )
  .filter((list) => new Set(list.map((scope) => scope.label)).size === list.length)
const managed = fc.record({
  id: fc.uuid(),
  username: fc.constant(null),
  email: address,
  first_name: fc.constant(''),
  last_name: fc.constant(''),
  // Each flag absent as often as set: fc.option leaves one out one time in six.
  is_active: fc.oneof(fc.constant(undefined), fc.boolean()),
  is_staff: fc.oneof(fc.constant(undefined), fc.boolean()),
  is_superuser: fc.oneof(fc.constant(undefined), fc.boolean()),
  permissions: fc.oneof(fc.constant(undefined), fc.constant([] as string[])),
  groups: fc.oneof(fc.constant(undefined), fc.constant([] as string[])),
  last_login: fc.constant(null),
  created_at: fc.constant(''),
  updated_at: fc.constant(''),
})
// The groups they are in, as the page names them; adding one is searching, which the form's own test covers.
const memberships = fc
  .integer({ min: 0, max: 2 })
  .map((count) => Array.from({ length: count }, (_, index) => ({ value: `g${index}`, label: `group ${index}` })))

describe('managing somebody', () => {
  test.prop([
    managed,
    permissions,
    memberships,
    fc.subarray([0, 1]),
    fc.subarray([...FLAGS]),
    fc.constantFrom(200, 412, 400),
    fc.tuple(fc.integer({ min: 0, max: 2 }), fc.constantFrom(-1, 0)),
  ])(
    'sends every flag, grant, group and label as the form holds them, or the labels alone when only they may differ, against the version read, under a key',
    async (user, offered, groups, leaving, flipped, status, [labelled, off]) => {
      const labels = Array.from({ length: labelled }, (_, index) => ({ label: `l${index}`, name: `label ${index}` }))
      freshDom()
      const sent = vi.fn(async () =>
        json(
          status,
          (
            { 412: { detail: 'stale', current: user }, 400: { detail: 'Not yours to change.' } } as Record<
              number,
              unknown
            >
          )[status] ?? user,
          {
            ETag: '"2"',
          }
        )
      )
      vi.stubGlobal('fetch', sent)
      const person = { ...user, labellings: labels }
      render(<ManageUserForm user={person as never} etag='"1"' permissions={offered} groups={groups} mayLabel />)
      // In reach whoever they are: a label grants nothing.
      if (off < labelled && off >= 0) fireEvent.click(screen.getByRole('button', { name: 'Take off label 0' }))
      const held = {
        is_active: user.is_active ?? true,
        is_staff: user.is_staff ?? false,
        is_superuser: user.is_superuser ?? false,
      }
      for (const flag of FLAGS)
        expect((document.querySelector(`input[name=${flag}]`) as HTMLInputElement).checked).toBe(
          held[flag] || (flag === 'is_staff' && held.is_superuser)
        )
      // A superuser's staff flag, permissions and groups are out of reach: a click on them changes nothing.
      const locked = held.is_superuser
      // A browser sends nothing to a disabled control, where jsdom still would: one locked is asked, not clicked.
      const reach = (control: HTMLElement) =>
        locked ? expect(control.matches(':disabled')).toBe(true) : fireEvent.click(control)
      const flip = (flag: string) => fireEvent.click(document.querySelector(`input[name=${flag}]`) as HTMLInputElement)
      for (const flag of flipped.filter((flag) => flag !== 'is_superuser'))
        if (flag === 'is_staff') reach(document.querySelector(`input[name=${flag}]`) as HTMLInputElement)
        else flip(flag)
      const granted = locked ? [] : offered.slice(0, 1)
      for (const scope of offered.slice(0, 1))
        reach(screen.getByRole('checkbox', { name: new RegExp(`^${scope.label} `) }))
      const left = groups.filter((_, index) => leaving.includes(index))
      for (const group of left) reach(screen.getByRole('button', { name: `Take out of ${group.label}` }))
      const gone = locked ? [] : left
      // Last: turning superuser on keeps what was changed below it, sent as changed.
      if (flipped.includes('is_superuser')) flip('is_superuser')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      const request = calls(sent)[0][0] as Request
      expect(request.headers.get('If-Match')).toBe('"1"')
      expect(request.headers.get('Idempotency-Key')).toBeTruthy()
      const after = Object.fromEntries(
        FLAGS.map((flag) => [
          flag,
          flipped.includes(flag) && !(locked && flag === 'is_staff') ? !held[flag] : held[flag],
        ])
      ) as typeof held
      const touched = flipped.some((flag) => after[flag] !== held[flag]) || granted.length > 0 || gone.length > 0
      const labelling = { labels: labels.filter((_, index) => index !== off).map((label) => label.label) }
      // Labels alone name no access, so no fresh proof is asked for them.
      if (!touched) expect(await request.json()).toEqual(labelling)
      else
        expect(await request.json()).toEqual({
          ...labelling,
          ...after,
          // A superuser is staff too.
          is_staff: after.is_staff || after.is_superuser,
          permissions: granted.map((scope) => scope.name),
          groups: groups.filter((group) => !gone.includes(group)).map((group) => group.value),
        })
      if (status === 400) await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not yours to change.'))
      else await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
    }
  )

  // One property per way, so each is sent every run.
  for (const active of [false, true])
    test.prop([fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 3 }), fc.nat(), fc.boolean()])(
      `lets every picked person sign in or stops them, under one key, reading the page again once done: ${active}`,
      async (ids, left, works) => {
        freshDom()
        const sent = vi.fn(async () => (works ? json(200, {}) : json(400, { detail: 'Not yours to change.' })))
        vi.stubGlobal('fetch', sent)
        render(
          <BulkSelection ids={ids}>
            <PeopleBulkActions />
            {ids.map((id) => (
              <RowBox key={id} id={id} label={`Pick ${id}`} />
            ))}
          </BulkSelection>
        )
        // One row left unpicked wherever there is more than one.
        const picked = ids.length > 1 ? ids.filter((_, index) => index !== left % ids.length) : ids
        for (const id of picked) fireEvent.click(screen.getByRole('checkbox', { name: `Pick ${id}` }))
        const name = active ? 'Activate' : 'Deactivate'
        fireEvent.click(screen.getByRole('button', { name }))
        fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!)
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/set-active/'])
        expect(request.headers.get('Idempotency-Key')).toBeTruthy()
        expect(await request.json()).toEqual({ ids: picked, is_active: active })
        await vi.waitFor(() => expect(works ? toast.success : toast.error).toHaveBeenCalled())
        expect(navigation.refresh).toHaveBeenCalledTimes(works ? 1 : 0)
      }
    )
})
{%- if cookiecutter.oauth_provider != "excluded" %}

describe("a device's request to sign in", () => {
  test.prop([fc.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/), fc.boolean(), fc.boolean()])(
    'is answered once, allowed or denied, and a refusal leaves both answers open',
    async (code, allow, ok) => {
      freshDom()
      const sent = vi.fn(async () => (ok ? json(200, {}) : json(400, { detail: 'Expired.' })))
      vi.stubGlobal('fetch', sent)
      render(<DeviceConsent userCode={code} />)
      fireEvent.click(screen.getAllByRole('button')[allow ? 0 : 1])
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      const request = calls(sent)[0][0] as Request
      expect(new URL(request.url).pathname).toContain(code)
      expect(new URL(request.url).pathname.endsWith(allow ? 'approve/' : 'deny/')).toBe(true)
      expect(request.headers.get('Idempotency-Key')).toBeTruthy()
      if (ok) {
        expect((await screen.findByRole('status')).textContent?.length).toBeGreaterThan(0)
        expect(screen.queryAllByRole('button')).toHaveLength(0)
      } else {
        await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Expired.'))
        expect(screen.getAllByRole('button')).toHaveLength(2)
      }
    }
  )
})
{%- endif %}
