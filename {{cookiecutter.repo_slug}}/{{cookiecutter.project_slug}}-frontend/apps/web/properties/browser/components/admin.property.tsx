import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'
import { DeleteAccountButton } from '@/components/app-admin/DeleteAccountButton'
import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'
import { GroupForm } from '@/components/app-admin/GroupForm'
import { LabelForm } from '@/components/app-admin/LabelForm'
import { ScheduleEditor } from '@/components/app-admin/ScheduleEditor'
import { ScheduledTaskActions } from '@/components/app-admin/ScheduledTaskActions'
import { SiteSettingsForm } from '@/components/app-admin/SiteSettingsForm'
import { SiteSwitchesForm } from '@/components/app-admin/SiteSwitchesForm'
import { DashboardShell } from '@/components/app/DashboardShell'

import type { Translate } from '@/i18n/config'
import { mayDeletePerson } from '@/lib/access'
import { runDuration, runFlag, scheduleLabel } from '@/lib/scheduledTasks'

import { confirming, freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { afterAll, describe, expect, vi } from 'vitest'

// The top bar's widgets fetch and have properties of their own; here they are only furniture.
vi.mock('@/components/app-search/CommandPalette', () => ({ CommandPalette: () => null }))
vi.mock('@/components/app-auth/NotificationBell', () => ({ NotificationBell: () => null }))
vi.mock('@/components/app-auth/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }))

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const PERMISSIONS = [
  { name: 'users:grant:rights', label: 'Grant' },
  { name: 'users:manage:user', label: 'Manage' },
]
const NAMES = PERMISSIONS.map((scope) => scope.name)
const name = fc.stringMatching(/^[a-z][a-z0-9]{0,11}$/)
const held = fc.oneof(fc.constant(undefined), fc.subarray(NAMES))
const answer = fc.constantFrom(200, 412, 400)

const answering = (status: number, body: unknown) => {
  const sent = vi.fn(async () =>
    status === 200
      ? json(200, body)
      : json(status, status === 412 ? { detail: 'stale', current: body } : { detail: 'No.' })
  )
  vi.stubGlobal('fetch', sent)
  return sent
}

describe('a group', () => {
  // One property per kind, so a new group and a changed one are both reached every run.
  for (const kind of ['new', 'existing'] as const)
    test.prop([kind === 'new' ? fc.constant(undefined) : fc.tuple(name, held), name, fc.subarray(NAMES), answer])(
      `is made or changed to exactly the name and permissions the form holds: ${kind}`,
      async (existing, typed, flipped, status) => {
        freshDom()
        const group = existing && {
          id: 'g1',
          name: existing[0],
          permissions: existing[1],
          created_at: '',
          updated_at: '',
        }
        const sent = answering(status, { id: 'g9', name: typed, permissions: [] })
        render(<GroupForm group={group as never} etag='"1"' permissions={PERMISSIONS} />)
        const box = screen.getByLabelText('Name') as HTMLInputElement
        fireEvent.change(box, { target: { value: typed } })
        for (const permission of flipped)
          fireEvent.click(
            screen.getByRole('checkbox', {
              name: new RegExp(`^${PERMISSIONS.find((s) => s.name === permission)!.label} `),
            })
          )
        fireEvent.click(screen.getByRole('button', { name: group ? 'Save' : 'Create' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        const was = new Set(group?.permissions ?? [])
        const expected = NAMES.filter((permission) => was.has(permission) !== flipped.includes(permission))
        expect(request.method).toBe(group ? 'PATCH' : 'POST')
        expect(request.headers.get('If-Match')).toBe(group ? '"1"' : null)
        expect(request.headers.get('Idempotency-Key')).toBeTruthy()
        const body = await request.json()
        expect([body.name, [...body.permissions].sort()]).toEqual([typed, expected])
        if (status === 200 && !group) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/groups/g9'))
        else if (status !== 400) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
        else await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
      }
    )

  test.prop([name, answer], { examples: [['staff', 200]] })(
    'is deleted against the version read, and left for the list only once gone',
    async (named, status) => {
      freshDom()
      const sent = vi.fn(async () =>
        status === 200 ? new Response(null, { status: 204 }) : json(status, { detail: 'No.' })
      )
      vi.stubGlobal('fetch', sent)
      const group = { id: 'g1', name: named, permissions: [], created_at: '', updated_at: '' }
      render(<GroupForm group={group as never} etag='"4"' permissions={PERMISSIONS} />)
      await confirming(screen.getByRole('button', { name: 'Delete' }))
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      expect([request.method, request.headers.get('If-Match')]).toEqual(['DELETE', '"4"'])
      if (status === 200) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/groups'))
      else expect(navigation.push).not.toHaveBeenCalledWith('/groups')
    }
  )
})

describe('an announcement', () => {
  const CHANNELS = ['inbox', 'email', 'push'] as const
  const DRAFT = {
    id: 'n1',
    title: 'Was',
    body: 'Said.',
    channels: ['inbox'],
    audience: undefined as Record<string, string[]> | undefined,
    forced: false,
    marketing: false,
  }
  const EVERYBODY = {}
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  for (const draft of [undefined, DRAFT, { ...DRAFT, forced: true }, { ...DRAFT, marketing: true }])
    test.prop(
      [name, fc.subarray([...CHANNELS], { minLength: 1 }), fc.constantFrom('willing', 'marketing', 'forced'), answer],
      {
        examples: [
          ['news', ['inbox', 'push'], 'forced', 200],
          ['news', ['email'], 'marketing', 412],
          ['news', ['email'], 'willing', 400],
        ],
      }
    )(
      `is saved as written, to the channels ticked, never both forced and marketing: ${JSON.stringify(draft)}`,
      async (title, channels, reaching, status) => {
        freshDom()
        const sent = answering(status, DRAFT)
        const audience = { is_staff: ['true'] }
        render(
          <AnnouncementForm
            audience={audience}
            people={2}
            channels={[...CHANNELS]}
            mayForce
            draft={draft as never}
            etag='"1"'
          />
        )
        fireEvent.change(screen.getByLabelText('Title'), { target: { value: title } })
        fireEvent.change(screen.getByLabelText('Message'), { target: { value: `${title}!` } })
        for (const channel of CHANNELS) {
          const box = document.querySelector(`input[value=${channel}]`) as HTMLInputElement
          if (box.checked !== channels.includes(channel)) fireEvent.click(box)
        }
        fireEvent.click(document.querySelector(`input[value=${reaching}]`) as HTMLInputElement)
        if (draft) expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true)
        press('Save draft')
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect([request.method, request.headers.get('If-Match')]).toEqual(draft ? ['PATCH', '"1"'] : ['POST', null])
        expect(await request.json()).toEqual({
          title,
          body: `${title}!`,
          audience,
          channels,
          forced: reaching === 'forced',
          marketing: reaching === 'marketing',
        })
        if (status === 400) await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
        else if (status === 200 && !draft)
          await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/announcements/n1'))
        // A new one has no version to be behind.
        else if (draft) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
        if (status !== 200) expect(navigation.push).not.toHaveBeenCalled()
      }
    )

  for (const act of ['Send', 'Delete draft'])
    test.prop([answer], { examples: [[200], [412], [400]] })(
      `is sent once confirmed, or deleted, against the version read: ${act}`,
      async (status) => {
        freshDom()
        const sent = answering(status, DRAFT)
        // Without the right to force, that choice isn't offered.
        render(
          <AnnouncementForm
            audience={EVERYBODY}
            people={2}
            channels={[...CHANNELS]}
            mayForce={false}
            draft={DRAFT as never}
            etag='"4"'
          />
        )
        expect(document.querySelector('input[value=forced]')).toBeNull()
        press(act)
        expect(sent).not.toHaveBeenCalled()
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: act }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect([request.method, request.headers.get('If-Match')]).toEqual([act === 'Send' ? 'POST' : 'DELETE', '"4"'])
        if (status === 400) await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
        else if (status === 200 && act !== 'Send')
          await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/announcements'))
        else await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      }
    )
})

describe('a label', () => {
  const LABEL = { id: 'l1', slug: 'was', name: 'Was', reason: undefined, created_at: '', updated_at: '' }
  for (const label of [undefined, LABEL])
    test.prop([name, fc.option(name, { nil: undefined }), answer], {
      examples: [
        ['press', undefined, 200],
        ['press', 'mine', 412],
      ],
    })(
      `is saved under a short name that follows its own only while new and untouched: ${label ? 'changed' : 'new'}`,
      async (named, slug, status) => {
        freshDom()
        const sent = answering(status, { ...LABEL, name: named })
        render(<LabelForm label={label as never} etag='"1"' />)
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: `${named} One` } })
        if (slug) fireEvent.change(screen.getByLabelText('Short name for code'), { target: { value: slug } })
        fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Because.' } })
        fireEvent.click(screen.getByRole('button', { name: label ? 'Save' : 'Create' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect(request.method).toBe(label ? 'PATCH' : 'POST')
        expect(request.headers.get('If-Match')).toBe(label ? '"1"' : null)
        expect(await request.json()).toEqual({
          name: `${named} One`,
          slug: slug ?? (label ? 'was' : `${named}-one`),
          reason: 'Because.',
        })
        if (status === 400) await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
        else if (status === 200 && !label)
          await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/labels'))
        else await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      }
    )

  test.prop([answer], { examples: [[200], [412], [400]] })(
    'is deleted against the version read, and left for the list only once gone',
    async (status) => {
      freshDom()
      const sent = vi.fn(async () =>
        status === 200
          ? new Response(null, { status: 204 })
          : json(status, status === 412 ? { detail: 'stale', current: LABEL } : { detail: 'No.' })
      )
      vi.stubGlobal('fetch', sent)
      render(<LabelForm label={LABEL as never} etag='"4"' />)
      await confirming(screen.getByRole('button', { name: 'Delete' }))
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      expect([request.method, request.headers.get('If-Match')]).toEqual(['DELETE', '"4"'])
      if (status === 200) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/labels'))
      else if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      else await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
      if (status !== 200) expect(navigation.push).not.toHaveBeenCalledWith('/labels')
    }
  )
})

describe('a list of email domains', () => {
  const LINK = 'https://lists.example.test/all.txt'
  const TYPED = { id: 'd1', name: 'Was', effect: 'allow', url: '', text: 'was.test' }
  const LINKED = { id: 'd1', name: 'Was', effect: 'refuse', url: LINK, text: '' }
  const source = fc.constantFrom('typed' as const, 'file' as const, 'link' as const)

  for (const list of [undefined, TYPED, LINKED])
    test.prop([name, source, answer], {
      examples: [
        ['ours', 'typed', 200],
        ['ours', 'file', 412],
        ['ours', 'link', 400],
      ],
    })(
      `is saved with one source, whichever it had: ${list ? list.url || 'typed' : 'new'}`,
      async (named, from, status) => {
        freshDom()
        const sent = answering(status, { ...TYPED, name: named })
        render(<EmailDomainListForm list={list as never} etag={list ? '"1"' : null} />)
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: named } })
        fireEvent.change(screen.getByLabelText('What it does'), { target: { value: 'allow' } })
        fireEvent.click(
          screen.getByRole('radio', { name: from === 'link' ? 'A link, read every day' : 'Typed in here' })
        )
        if (from === 'link') fireEvent.change(screen.getByLabelText('Link'), { target: { value: `${LINK}?v=2` } })
        else if (from === 'typed') fireEvent.change(screen.getByLabelText('Domains'), { target: { value: 'b.test' } })
        else {
          const files = screen.getByLabelText('Fill from a file')
          fireEvent.change(files, { target: { files: [{ text: async () => 'b.test' }] } })
          await vi.waitFor(() => expect((screen.getByLabelText('Domains') as HTMLInputElement).value).toBe('b.test'))
          fireEvent.change(files, { target: { files: [] } })
        }
        fireEvent.click(screen.getByRole('button', { name: list ? 'Save' : 'Create' }))
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect([request.method, request.headers.get('If-Match')]).toEqual(list ? ['PATCH', '"1"'] : ['POST', null])
        expect(await request.json()).toEqual({
          name: named,
          effect: 'allow',
          url: from === 'link' ? `${LINK}?v=2` : '',
          text: from === 'link' ? '' : 'b.test',
        })
        if (status === 400) await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
        else if (status === 200 && !list)
          await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/email-domains'))
        else await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      }
    )

  test.prop([answer], { examples: [[200], [412], [400]] })('is left for the lists only once gone', async (status) => {
    freshDom()
    const sent = vi.fn(async () =>
      status === 200
        ? new Response(null, { status: 204 })
        : json(status, status === 412 ? { detail: 'stale', current: TYPED } : { detail: 'No.' })
    )
    vi.stubGlobal('fetch', sent)
    render(<EmailDomainListForm list={TYPED as never} etag='"4"' />)
    await confirming(screen.getByRole('button', { name: 'Delete' }))
    await vi.waitFor(() => expect(sent).toHaveBeenCalled())

    expect((calls(sent)[0][0] as Request).method).toBe('DELETE')
    if (status === 200) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/email-domains'))
    else if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
    else await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
  })
})

describe('the site settings', () => {
  const policy = fc.constantFrom('everyone', 'staff', 'superusers')

  // One property per answer, counted or not, so both are reached every run.
  for (const counted of [true, false])
    test.prop(
      [
        fc.option(policy, { nil: undefined }),
        policy,
        fc.boolean(),
        fc.boolean(),
        counted ? fc.nat(9) : fc.constant(null),
        answer,
      ],
      {
        // A stricter rung with its mail, and a looser one, which a third of the draws leave unchanged instead.
        examples: [
          [undefined, 'superusers', true, true, counted ? 2 : null, 200],
          ['superusers', 'everyone', true, true, counted ? 0 : null, 200],
        ],
      }
    )(
      `send a changed rung, and the mail choice only when it is stricter, saying how many it signed out: counted ${counted}`,
      async (saved, chosen, superuser, mail, signedOut, status) => {
        freshDom()
        const sent = answering(status, { login_policy: chosen, signed_out: signedOut, created_at: '', updated_at: '' })
        const settings = { login_policy: saved, signed_out: null, created_at: '', updated_at: '' }
        render(<SiteSettingsForm settings={settings as never} etag='"2"' isSuperuser={superuser} mayChange />)
        const labels: Record<string, string> = {
          everyone: 'Everyone',
          staff: 'Staff and superusers',
          superusers: 'Superusers only',
        }
        const rung = screen.getByRole('radio', { name: labels[chosen] }) as HTMLInputElement
        // A browser sends no click to a disabled control; fireEvent would.
        if (!rung.disabled) fireEvent.click(rung)
        expect(rung.disabled).toBe(chosen === 'superusers' && !superuser)

        // A disabled rung was never chosen, so what is held is what was saved.
        const ladder = ['everyone', 'staff', 'superusers']
        const held = rung.disabled ? (saved ?? 'everyone') : chosen
        const stricter = ladder.indexOf(held) > ladder.indexOf(saved ?? 'everyone')
        const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
        if (held === (saved ?? 'everyone')) {
          expect([save.disabled, screen.queryByRole('checkbox')]).toEqual([true, null])
          return
        }
        if (!stricter) expect(screen.queryByRole('checkbox')).toBeNull()
        else if (mail) fireEvent.click(screen.getByRole('checkbox', { name: /Email the people/ }))
        fireEvent.click(save)
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())

        const request = calls(sent)[0][0] as Request
        expect(request.headers.get('If-Match')).toBe('"2"')
        // Who may sign up was left as the answer read it: unsaid, anybody.
        expect(await request.json()).toEqual({
          login_policy: held,
          signup_policy: 'open',
          mail_the_people_signed_out: stricter && mail,
        })
        if (status === 200) {
          const count = signedOut ?? 0
          await vi.waitFor(() =>
            expect(toast.success).toHaveBeenCalledWith(
              count ? `Saved. ${count} ${count === 1 ? 'session' : 'sessions'} signed out.` : 'Saved.'
            )
          )
        } else if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
        else await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
      }
    )

  const signups = fc.constantFrom({% if cookiecutter.invitations != "excluded" %}'open', 'invitations', 'closed'{% else %}'open', 'closed'{% endif %})
  test.prop([fc.option(signups, { nil: undefined }), signups, answer], {
    // A change answered each way, whatever the seed draws.
    examples: [
      [undefined, 'closed', 200],
      ['closed', 'open', 412],
      ['closed', 'open', 400],
    ],
  })('send who may sign up once it is changed, and nothing else changed with it', async (saved, chosen, status) => {
    freshDom()
    const sent = answering(status, { login_policy: 'everyone', signup_policy: chosen, created_at: '', updated_at: '' })
    const settings = {
      login_policy: 'everyone',
      signup_policy: saved,
      signed_out: null,
      created_at: '',
      updated_at: '',
    }
    render(<SiteSettingsForm settings={settings as never} etag='"2"' isSuperuser mayChange />)
    const labels: Record<string, string> = { open: 'Anybody', invitations: 'Only the invited', closed: 'Nobody' }
    fireEvent.click(screen.getByRole('radio', { name: labels[chosen] }))

    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    if (chosen === (saved ?? 'open')) {
      expect(save.disabled).toBe(true)
      return
    }
    fireEvent.click(save)
    await vi.waitFor(() => expect(sent).toHaveBeenCalled())
    const request = calls(sent)[0][0] as Request
    expect(await request.json()).toEqual({
      login_policy: 'everyone',
      signup_policy: chosen,
      mail_the_people_signed_out: false,
    })
    if (status === 200) await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved.'))
    else if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
    else await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('No.'))
  })
})

describe('a scheduled task', () => {
  // Both pause states pinned: a draw that never pairs `pause` with a paused task leaves Resume unreached.
  test.prop([fc.subarray(['view', 'pause', 'run_now']), fc.boolean()], {
    examples: [
      [['view', 'pause', 'run_now'], true],
      [['view', 'pause', 'run_now'], false],
    ],
  })('offers exactly what its declaration allows, and each sends that act for that task', async (may, paused) => {
    freshDom()
    const sent = answering(200, {})
    const task = { name: 'clear_expired_tokens', may, effective: { paused } } as never
    render(<ScheduledTaskActions task={task} />)
    const offered = [
      ...(may.includes('pause') ? [[paused ? 'Resume' : 'Pause', paused ? 'resume' : 'pause']] : []),
      ...(may.includes('run_now') ? [['Run now', 'run']] : []),
    ]
    const labels = offered.map(([label]) => label)
    expect(screen.queryAllByRole('button').map((button) => button.textContent)).toEqual(labels)
    for (const [label, act] of offered) {
      const button = screen.getByRole('button', { name: label }) as HTMLButtonElement
      // Each waits out the one before: the buttons stay disabled while an act is on its way.
      await vi.waitFor(() => expect(button.disabled).toBe(false))
      sent.mockClear()
      fireEvent.click(button)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      const request = calls(sent)[0][0] as Request
      expect([request.method, new URL(request.url).pathname]).toEqual([
        'POST',
        `/v0/scheduled-tasks/clear_expired_tokens/${act}/`,
      ])
    }
  })

  // The key and what it was given, so the property sees the count as well as the unit.
  const withOptions = ((key: string, options: object) => ({ key, ...options })) as unknown as Translate
  const UNITS = { Days: 86400, Hours: 3600, Minutes: 60, Seconds: 1 } as const
  // A whole number of each unit, each its own case: a plain integer draw almost never lands on whole hours.
  test.each(Object.entries(UNITS))(
    'words a whole number of %s in the largest unit it is a whole number of',
    (_unit, size) =>
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 10_000 }).map((n) => n * size),
          (every) => {
            const { key, count } = scheduleLabel({ every, crontab: null }, withOptions) as unknown as {
              key: string
              count: number
            }
            const unit = key.replace('auth:scheduledTasksEvery', '') as keyof typeof UNITS
            expect(count * UNITS[unit]).toBe(every)
            expect(Object.values(UNITS).find((seconds) => every % seconds === 0)).toBe(UNITS[unit])
          }
        )
      )
  )
})

describe("a scheduled task run's duration", () => {
  const START = '2026-01-01T00:00:00.000Z'
  const run = (seconds: number) => ({
    last_started_at: START,
    last_finished_at: new Date(Date.parse(START) + seconds * 1000).toISOString(),
    last_outcome: 'succeeded' as never,
  })
  // Each band pinned: a draw over hours rarely lands under a minute.
  test.prop([fc.double({ min: 0, max: 20_000, noNaN: true })], {
    examples: [[4.2], [30], [59.6], [192], [3599], [3600], [3840], [7230]],
  })('words a run in seconds, minutes and seconds, or hours and minutes, by how long it took', (seconds) => {
    const words = runDuration(run(seconds), 'en')!
    const whole = Math.round(seconds)
    if (seconds < 9.95) expect(words).toMatch(/^\d+(\.\d)? sec$/)
    else if (whole < 60) expect(words).toMatch(/^\d+ sec$/)
    else if (whole < 3600) expect(words).toMatch(/^\d+ min( \d+ sec)?$/)
    else expect(words).toMatch(/^\d+ hr( \d+ min)?$/)
  })
})

describe("a scheduled task run's flag", () => {
  const OUTCOMES = ['succeeded', 'failed', 'rejected', 'retried', 'ignored', null] as const
  const flagT = ((key: string) => key) as never
  // Every outcome every run, finished or not: none of them is left to a draw.
  test.prop([fc.boolean()])(
    'flags a run that failed or has no end, and says nothing of one that went well',
    (started) => {
      for (const outcome of OUTCOMES)
        for (const finished of [true, false]) {
          const flag = runFlag(
            {
              last_started_at: started ? '2026-01-01T00:00:00Z' : null,
              last_finished_at: finished ? '2026-01-01T00:00:01Z' : null,
              last_outcome: outcome as never,
            },
            flagT
          )
          if (started && !finished) expect(flag?.label).toBe('auth:scheduledTasksNotFinished')
          else if (outcome === 'failed' || outcome === 'rejected') expect(flag?.failed).toBe(true)
          else if (outcome === 'retried' || outcome === 'ignored') expect(flag?.failed).toBe(false)
          else expect(flag).toBeNull()
        }
    }
  )
})

describe('The groups of the menu', () => {
  const GROUPS = ['Account', 'Konto, usw.', 'Développeur']
  const APP = { href: 'http://test-project.test', label: 'app' }
  const LABELS = { navigation: 'Admin', toggleSidebar: 'Toggle', account: 'Yours' }

  test.prop(
    [
      fc.uniqueArray(fc.constantFrom(...GROUPS)),
      fc.array(fc.constantFrom(...GROUPS), { maxLength: 6 }),
      fc.boolean(),
      fc.constantFrom('/people', '/in-0'),
    ],
    {
      examples: [
        [['Account'], ['Account', 'Développeur', 'Konto, usw.', 'Konto, usw.'], true, '/people'],
        [[], ['Account'], false, '/in-0'],
      ],
    }
  )('fold once per press, and the cookie says which, where one may be kept', (left, presses, kept, path) => {
    freshDom()
    window.localStorage.clear()
    document.cookie = 'sidebar_state=; path=/; max-age=0'
    if (!kept) window.localStorage.setItem('storage-off', '["sidebar_state"]')
    navigation.pathname = path
    render(
      <DashboardShell
        brandName="Brand"
        segment="Admin"
        navItems={[
          { href: '/people', label: 'People', icon: null },
          ...GROUPS.map((group, at) => ({ href: `/in-${at}`, label: `Entry ${at}`, icon: null, group })),
        ]}
        app={APP}
        profileHref="/profile"
        userName="jane"
        labels={LABELS}
        sidebarOpen
        sidebarFolded={left}
      >
        <p>page</p>
      </DashboardShell>
    )

    let folded = left
    for (const name of presses) {
      fireEvent.click(screen.getByRole('button', { name }))
      folded = folded.includes(name) ? folded.filter((each) => each !== name) : [...folded, name]
    }

    expect(
      GROUPS.filter((name) => screen.getByRole('button', { name }).getAttribute('aria-expanded') === 'false')
    ).toEqual(GROUPS.filter((name) => folded.includes(name)))
    // The title is lit in place of the entry it hides.
    const lit = screen.getByRole('button', { name: 'Account' }).className.includes('text-sidebar-active-foreground')
    expect(lit).toBe(path === '/in-0' && folded.includes('Account'))
    const said = /sidebar_state=([^;]*)/.exec(document.cookie)?.[1]
    expect(said && decodeURIComponent(said)).toBe(kept && presses.length > 0 ? ['true', ...folded].join() : undefined)
    window.localStorage.clear()
  })
})

describe('the admin shell', () => {
  const SECTIONS = ['/people', '/groups', '/documents']
  const PATHS = ['/people', '/people/u1', '/groups/new', '/documents', '/settings', '/', '/groupsish']
  const PRESSES = ['trigger', 'rail', 'keys', 'ctrl keys', 'b alone', 'other keys', 'escape'] as const
  // The deepest of the sections and the settings the path sits under, or none.
  const litFor = (path: string) =>
    [...SECTIONS, '/settings']
      .filter((href) => path === href || path.startsWith(`${href}/`))
      .sort((one, other) => other.length - one.length)[0]
  const SETTINGS = { href: '/settings', label: 'settings', icon: null }
  const APP = { href: 'http://test-project.test', label: 'app' }
  const LABELS = { navigation: 'Admin', toggleSidebar: 'Toggle', account: 'Account' }
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  const width = (pixels: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: pixels })

  afterAll(() => width(1024))

  test.prop([fc.constantFrom(...PATHS), fc.boolean(), fc.array(fc.constantFrom(...PRESSES), { maxLength: 7 })], {
    // Both screens, a section and the settings lit, a collapse and a drawer opened, every one of every run.
    examples: [
      ['/people/u1', false, ['trigger', 'rail', 'keys', 'ctrl keys', 'b alone', 'other keys', 'escape']],
      ['/settings', false, []],
      ['/groups/new', true, ['trigger', 'other keys']],
      ['/', true, ['keys', 'escape', 'keys', 'keys']],
    ],
  })('lights where the page is, and collapses or opens the sidebar once per toggle', async (path, narrow, presses) => {
    freshDom()
    width(narrow ? 500 : 1280)
    navigation.pathname = path
    render(
      <DashboardShell
        brandName="Brand"
        segment="Admin"
        navItems={SECTIONS.map((href) => ({ href, label: href.slice(1), icon: null }))}
        settings={SETTINGS}
        app={APP}
        profileHref={`${APP.href}/profile`}
        userName="jane"
{%- if cookiecutter.profile_photo != "excluded" %}
        photo={narrow ? undefined : 'http://api.test/photo'}
{%- endif %}
        labels={LABELS}
        sidebarOpen
      >
        <p>page</p>
      </DashboardShell>
    )
    const toggles = () => screen.getAllByRole('button', { name: 'Toggle' })
    // Whether the sidebar is collapsed (wide) or the drawer open (narrow): the model the presses are checked against.
    let odd = false
    for (const press of presses) {
      if (press === 'keys') fireEvent.keyDown(window, { key: 'b', metaKey: true })
      else if (press === 'ctrl keys') fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
      else if (press === 'b alone') fireEvent.keyDown(window, { key: 'b' })
      else if (press === 'other keys') fireEvent.keyDown(window, { key: 'k', metaKey: true })
      else if (press === 'escape') fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      // On a narrow screen the sidebar's edge is inside the drawer, so the trigger stands in for it.
      else fireEvent.click(toggles()[press === 'rail' && !narrow ? 1 : 0])
      await settle()
      if (['trigger', 'rail', 'keys', 'ctrl keys'].includes(press)) odd = !odd
      // Escape shuts an open drawer; a wide sidebar is no dialog and ignores it.
      if (press === 'escape' && narrow) odd = false
    }

    if (!narrow) {
      const sidebar = document.querySelector('[data-slot="sidebar"]') as HTMLElement
      expect(sidebar.dataset.state).toBe(odd ? 'collapsed' : 'expanded')
    } else {
      expect(screen.queryAllByRole('dialog')).toHaveLength(odd ? 1 : 0)
    }
    if (narrow && !odd) return
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.getAttribute('href'))).toEqual(litFor(path) ? [litFor(path)] : [])
    if (narrow) {
      // Choosing a page shuts the drawer it was chosen in. jsdom cannot follow the link, so it is not asked to.
      document.addEventListener('click', (event) => event.preventDefault(), { once: true })
      fireEvent.click(screen.getByRole('link', { name: 'people' }))
      await vi.waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0))
    }
  })
})

describe("a task's schedule", () => {
  const CODE = { every: null, crontab: '0 3 * * *', paused: false, on_restart: null }
  const start = fc.constantFrom({ every: 3600, crontab: null }, { every: null, crontab: '15 2 * * *' })
  const saving = fc.oneof(
    fc.record({
      kind: fc.constant('every' as const),
      amount: fc.integer({ min: 1, max: 99 }),
      unit: fc.constantFrom(['seconds', 1], ['minutes', 60], ['hours', 3600], ['days', 86400]),
    }),
    fc.record({ kind: fc.constant('crontab' as const), crontab: fc.constantFrom('5 4 * * *', '0 */2 * * 1') }),
    fc.record({ kind: fc.constant('reset' as const) })
  )

  test.prop([start, saving, fc.constantFrom(200, 412)], {
    // From a period and from a crontab; to a period, to a crontab and back to the code's; taken and found stale.
    examples: [
      [{ every: 3600, crontab: null }, { kind: 'every', amount: 30, unit: ['minutes', 60] }, 200],
      [{ every: null, crontab: '15 2 * * *' }, { kind: 'every', amount: 2, unit: ['hours', 3600] }, 200],
      [{ every: null, crontab: '15 2 * * *' }, { kind: 'crontab', crontab: '5 4 * * *' }, 200],
      [{ every: null, crontab: '15 2 * * *' }, { kind: 'reset' }, 200],
      [{ every: 3600, crontab: null }, { kind: 'crontab', crontab: '5 4 * * *' }, 412],
    ],
  })(
    'sends exactly what was chosen, against the version shown, and closes once it is taken',
    async (from, to, status) => {
      freshDom()
      navigation.refresh.mockClear()
      const sent = answering(status, { detail: 'stale', current: {} })
      const task = {
        name: 'sweep_unused_attachments',
        title: 'Sweep',
        may: ['reschedule'],
        code: CODE,
        effective: { ...CODE, ...from },
      } as never
      render(<ScheduleEditor task={task} etag='"t-1"' />)
      fireEvent.click(screen.getByRole('button', { name: 'Change schedule' }))
      await screen.findByRole('region')

      // Moved from the code's 0 3 * * * either way, so setting it back is offered.
      if (to.kind === 'reset') fireEvent.click(screen.getByRole('button', { name: "Back to the code's schedule" }))
      else {
        if (to.kind === 'every') {
          fireEvent.click(screen.getByRole('radio', { name: 'Every' }))
          fireEvent.change(screen.getByLabelText('How many'), { target: { value: String(to.amount) } })
          fireEvent.change(screen.getByLabelText('Unit'), { target: { value: to.unit[0] } })
        } else {
          fireEvent.click(screen.getByRole('radio', { name: 'At a crontab' }))
          fireEvent.change(screen.getByLabelText('Crontab', { exact: true }), { target: { value: to.crontab } })
        }
        fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      }
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      const path = '/v0/scheduled-tasks/sweep_unused_attachments/'
      if (to.kind === 'reset')
        expect([request.method, new URL(request.url).pathname]).toEqual(['POST', `${path}reset/`])
      else {
        expect([request.method, new URL(request.url).pathname]).toEqual(['PATCH', path])
        expect(request.headers.get('If-Match')).toBe('"t-1"')
        expect(await request.json()).toEqual(
          to.kind === 'every' ? { every: to.amount * (to.unit[1] as number) } : { crontab: to.crontab }
        )
      }
      await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
      if (status === 200) await vi.waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    }
  )

  test.prop([fc.constantFrom('Sweep', null), fc.boolean()], {
    examples: [
      [null, false],
      ['Sweep', true],
    ],
  })('goes by its name without a title, and is set back only once moved', async (title, moved) => {
    freshDom()
    const effective = moved ? { ...CODE, crontab: '5 4 * * *' } : CODE
    const task = { name: 'sweep', title, code: CODE, effective } as never
    render(<ScheduleEditor task={task} etag={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change schedule' }))
    expect((await screen.findByRole('region')).textContent).toContain(title ?? 'sweep')
    expect(screen.queryByRole('button', { name: "Back to the code's schedule" }) !== null).toBe(moved)
  })
})

describe("somebody's account", () => {
  test.prop([fc.constantFrom('erase' as const, 'anonymize' as const), name, fc.constantFrom(204, 400, 500)])(
    'is deleted only once confirmed, said to be erased or anonymized, and left for everybody only once gone',
    async (mode, named, status) => {
      freshDom()
      const sent = vi.fn(async () =>
        status === 204 ? new Response(null, { status }) : json(status, { detail: 'No.' })
      )
      vi.stubGlobal('fetch', sent)
      const person = { id: 'u2', name: named }
      render(<DeleteAccountButton person={person} mode={mode} />)
      fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
      const dialog = await screen.findByRole('dialog')
      expect(dialog.textContent).toContain(`Delete ${named}'s account?`)
      expect(dialog.textContent?.includes('nameless')).toBe(mode === 'anonymize')
      expect(sent).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/users/u2/account/'])
      expect(request.headers.get('Idempotency-Key')).toBeTruthy()
      if (status === 204) await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/people'))
      else {
        await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
        expect(navigation.push).not.toHaveBeenCalled()
      }
    }
  )

  test.prop([fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean()])(
    'is offered for deletion exactly where the backend would delete it',
    (superuser, holds, themselves, ofASuperuser) => {
      const me = { id: 'u1', is_staff: true, is_superuser: superuser, permissions: holds ? ['users:delete:user'] : [] }
      const person = { id: themselves ? 'u1' : 'u2', is_superuser: ofASuperuser }

      expect(mayDeletePerson(me as never, person as never)).toBe(
        (superuser || holds) && !themselves && (!ofASuperuser || superuser)
      )
    }
  )
})

describe('the switches the environment may hand to the site', () => {
  // Each field left to the site (null) or fixed by the server configuration to a value of its own.
  const fixed = fc.record({
    // A rung, or a rule of the project's own named by its path.
    mfa_required: fc.option(fc.constantFrom('everyone', 'apps.users.rules.admins'), { nil: null }),
    mfa_required_from: fc.constant(null),
    mfa_pause_tokens: fc.option(fc.boolean(), { nil: null }),
    self_deletion: fc.option(fc.boolean(), { nil: null }),
    deletion_after_days: fc.option(fc.constant(30), { nil: null }),
{%- if cookiecutter.oauth_provider != "excluded" %}
    oauth_provider_mode: fc.option(fc.constant('auto'), { nil: null }),
{%- endif %}
    app_session_days: fc.option(fc.constant(0), { nil: null }),
    offered_languages: fc.option(fc.constant(['en']), { nil: null }),
{%- if cookiecutter.profile_photo != "excluded" %}
    profile_photo: fc.option(fc.constant(true), { nil: null }),
{%- endif %}
    delete_inactive: fc.option(fc.constant(false), { nil: null }),
    inactive_after_days: fc.option(fc.constant(730), { nil: null }),
    inactive_warning_days: fc.option(fc.constant(30), { nil: null }),
    minimum_age: fc.option(fc.constant(0), { nil: null }),
    store_age_check: fc.option(fc.constant(false), { nil: null }),
    refuse_temporary_emails: fc.option(fc.constant(false), { nil: null }),
    unclear_bounces: fc.option(fc.constant(3), { nil: null }),
{%- if cookiecutter.data_export != "excluded" %}
    data_export: fc.option(fc.constant(true), { nil: null }),
    data_export_every_days: fc.option(fc.constant(1), { nil: null }),
    data_export_keep_days: fc.option(fc.constant(7), { nil: null }),
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    people_export: fc.option(fc.constant(false), { nil: null }),
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    offline: fc.option(fc.constant(false), { nil: null }),
    offline_days: fc.option(fc.constant(30), { nil: null }),
{%- endif %}
  })
  // A day, or the field cleared: from at once.
  // Everything left to the site, so every control is changed whatever the draws.
  const allOpen = {
    mfa_required: null,
    mfa_required_from: null,
    mfa_pause_tokens: null,
    self_deletion: null,
    deletion_after_days: null,
{%- if cookiecutter.oauth_provider != "excluded" %}
    oauth_provider_mode: null,
{%- endif %}
    app_session_days: null,
    offered_languages: null,
{%- if cookiecutter.profile_photo != "excluded" %}
    profile_photo: null,
{%- endif %}
    delete_inactive: null,
    inactive_after_days: null,
    inactive_warning_days: null,
    minimum_age: null,
    store_age_check: null,
    refuse_temporary_emails: null,
    unclear_bounces: null,
{%- if cookiecutter.data_export != "excluded" %}
    data_export: null,
    data_export_every_days: null,
    data_export_keep_days: null,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
    people_export: null,
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
    offline: null,
    offline_days: null,
{%- endif %}
  }
  // Saved, or found changed by somebody else meanwhile, which brings theirs.
  test.prop([fixed, fc.boolean(), fc.constantFrom('2027-03-04', ''), fc.constantFrom(200, 412)], {
    examples: [
      [allOpen, true, '2027-03-04', 200],
      [allOpen, true, '', 412],
      [{ ...allOpen, mfa_required: 'apps.users.rules.admins' }, true, '', 200],
    ],
  })(
    'open only what the server left to the site, and send only what was changed of that',
    async (env, mayChange, from, status) => {
      freshDom()
      const sent = answering(status, status === 412 ? { detail: 'stale', current: {} } : {})
      const settings = {
        mfa_required: 'off',
        mfa_required_from: '2026-01-01',
        mfa_pause_tokens: false,
        self_deletion: false,
        deletion_after_days: 14,
{%- if cookiecutter.oauth_provider != "excluded" %}
        oauth_provider_mode: 'off',
{%- endif %}
        app_session_days: 90,
        offered_languages: null,
        languages: ['en', 'tr'],
{%- if cookiecutter.profile_photo != "excluded" %}
        profile_photo: true,
{%- endif %}
        delete_inactive: false,
        inactive_after_days: 730,
        inactive_warning_days: 30,
        minimum_age: 0,
        store_age_check: false,
        refuse_temporary_emails: false,
        unclear_bounces: 3,
{%- if cookiecutter.data_export != "excluded" %}
        data_export: true,
        data_export_every_days: 1,
        data_export_keep_days: 7,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
        people_export: false,
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        offline: false,
        offline_days: 30,
{%- endif %}
        fixed: env,
      }
      render(<SiteSwitchesForm settings={settings as never} etag='"2"' mayChange={mayChange} />)
      const open = (name: keyof typeof env) => mayChange && env[name] === null
      const control = (label: string) => screen.getByLabelText(new RegExp(`^${label}`)) as HTMLInputElement
      // Every control's new value, by the field it changes, and how a person gives it.
      const changes: [keyof typeof env, string, unknown, (each: HTMLInputElement) => void][] = [
        ['mfa_required', 'Who must have it', 'staff', (each) => fireEvent.change(each, { target: { value: 'staff' } })],
        [
          'mfa_required_from',
          'Required from',
          from || null,
          (each) => fireEvent.change(each, { target: { value: from } }),
        ],
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
        ['mfa_pause_tokens', 'Pause tokens of people without it', true, (each) => fireEvent.click(each)],
{%- endif %}
        ['self_deletion', 'People may delete their own account', true, (each) => fireEvent.click(each)],
        [
          'deletion_after_days',
          'Days to change their mind',
          7,
          (each) => fireEvent.change(each, { target: { value: '7' } }),
        ],
{%- if cookiecutter.oauth_provider != "excluded" %}
        [
          'oauth_provider_mode',
          'Other apps signing people in with this site',
          'approval',
          (each) => fireEvent.change(each, { target: { value: 'approval' } }),
        ],
{%- endif %}
        [
          'app_session_days',
          'Days the app stays signed in unused',
          30,
          (each) => fireEvent.change(each, { target: { value: '30' } }),
        ],
        // Every language offered until some are picked: leaving Turkish out offers English alone.
        ['offered_languages', 'Türkçe', ['en'], (each) => fireEvent.click(each)],
{%- if cookiecutter.profile_photo != "excluded" %}
        ['profile_photo', 'People may have a profile photo', false, (each) => fireEvent.click(each)],
{%- endif %}
        ['delete_inactive', 'Delete accounts nobody uses', true, (each) => fireEvent.click(each)],
        [
          'inactive_after_days',
          'Days unused before an account is deleted',
          400,
          (each) => fireEvent.change(each, { target: { value: '400' } }),
        ],
        [
          'inactive_warning_days',
          'Days of warning before it',
          14,
          (each) => fireEvent.change(each, { target: { value: '14' } }),
        ],
        [
          'minimum_age',
          'Youngest age for an account',
          16,
          (each) => fireEvent.change(each, { target: { value: '16' } }),
        ],
        ['store_age_check', 'Ask the app stores for the age group', true, (each) => fireEvent.click(each)],
        ['refuse_temporary_emails', 'Refuse temporary email addresses', true, (each) => fireEvent.click(each)],
        [
          'unclear_bounces',
          'Refusals before an address counts as bad',
          5,
          (each) => fireEvent.change(each, { target: { value: '5' } }),
        ],
{%- if cookiecutter.data_export != "excluded" %}
        ['data_export', 'People may download their data', false, (each) => fireEvent.click(each)],
        [
          'data_export_every_days',
          'Days between two exports',
          3,
          (each) => fireEvent.change(each, { target: { value: '3' } }),
        ],
        [
          'data_export_keep_days',
          'Days an export can be downloaded',
          9,
          (each) => fireEvent.change(each, { target: { value: '9' } }),
        ],
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
        ['people_export', 'Staff may export people', true, (each) => fireEvent.click(each)],
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        ['offline', 'People may keep a copy of their own data on their device', true, (each) => fireEvent.click(each)],
        [
          'offline_days',
          'Days a device keeps its copy',
          9,
          (each) => fireEvent.change(each, { target: { value: '9' } }),
        ],
{%- endif %}
      ]
      for (const [name, label, , give] of changes) {
        // The project's own rule is named, not offered.
        if (name === 'mfa_required' && env.mfa_required === 'apps.users.rules.admins') {
          expect(screen.getByText('apps.users.rules.admins').tagName).toBe('CODE')
          continue
        }
        const each = control(label)
        expect(each.disabled).toBe(!open(name))
        if (open(name)) give(each)
      }
      expect(screen.queryAllByText('Set in the server configuration.').length > 0).toBe(
        Object.values(env).some((value) => value !== null)
      )
      const expected = Object.fromEntries(
        changes.filter(([name]) => open(name)).map(([name, , value]) => [name, value])
      )
      // Nobody who may not change them is offered a save.
      if (!mayChange) {
        expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
        return
      }
      const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
      expect(save.disabled).toBe(Object.keys(expected).length === 0)
      if (save.disabled) return
      fireEvent.click(save)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      expect(await (calls(sent)[0][0] as Request).json()).toEqual({ ...expected, mail_the_people_signed_out: false })
      if (status === 412) await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
    }
  )
})
