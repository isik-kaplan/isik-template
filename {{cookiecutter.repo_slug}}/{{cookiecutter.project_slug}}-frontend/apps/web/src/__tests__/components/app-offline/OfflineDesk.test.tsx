import { OfflineDesk } from '@/components/app-offline/OfflineDesk'

import { offlineCopy } from '@/__tests__/support/offline'
import { writeKept } from '@/lib/offlineKept'

import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const requirement = vi.hoisted(() => ({ current: 'full_with_optional_username' }))
vi.mock('@/config/names', () => ({ nameRequirement: () => requirement.current }))
const offline = vi.hoisted(() => ({ current: { copy: null as unknown, ready: false } }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline.current }))

type Device = Awaited<ReturnType<typeof offlineCopy>>
let device: Device | undefined

async function show(options: Parameters<typeof offlineCopy>[0] = {}, before?: (made: Device) => Promise<unknown>) {
  device = await offlineCopy(options)
  await before?.(device)
  offline.current = { copy: device.copy, ready: true }
  render(<OfflineDesk />)
  // Before the device was read.
  expect(screen.queryByRole('listitem')).toBeNull()
  expect(screen.queryByRole('region', { name: 'Profile' })).toBeNull()
  await screen.findByRole('region', { name: 'Inbox' })
  return device
}
const panel = (name: string) => within(screen.getByRole('region', { name }))
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const rename = ({ copy }: Device) => copy.update('profile', 'u1', { first_name: 'Ada' })
/** Sends what waits, then loses the internet again. */
const send = async (made: Device) => {
  made.on.line = true
  await made.copy.sync()
  made.on.line = false
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  cleanup()
  requirement.current = 'full_with_optional_username'
  device?.copy.close()
  device = undefined
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('OfflineDesk', () => {
  it('says so while it opens, and where there is no copy', () => {
    offline.current = { copy: null, ready: false }
    const { rerender } = render(<OfflineDesk />)
    expect(screen.getByRole('status').textContent).toBe('Opening your copy…')
    offline.current = { copy: null, ready: true }
    rerender(<OfflineDesk />)
    expect(screen.getByText(/^No copy of your data is kept in this browser\./)).toBeTruthy()
    expect(document.querySelector('svg')).toBeTruthy()
  })
})

describe('the inbox', () => {
  it('lists the latest first, and marks one read on the device, to be sent later', async () => {
    const { copy } = await show()
    const inbox = panel('Inbox')
    await waitFor(() =>
      expect(inbox.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'NewerJan 3, 2026, 12:00 PM',
        'OlderJan 2, 2026, 12:00 PMMark read',
      ])
    )
    expect(inbox.getByText('Newer').className).toBe('font-normal')
    expect(inbox.getByText('Older').className).toBe('')
    await userEvent.click(inbox.getByRole('button', { name: 'Mark read' }))

    await waitFor(() => expect(inbox.queryByRole('button')).toBeNull())
    expect((await copy.get('inbox', 'n1'))?.read_at).toBeTruthy()
    expect(panel('Waiting to be sent').getByRole('listitem').textContent).toBe(
      "Mark a notification as readWaiting: takes effect when you're onlineCancel"
    )
  })

  it('says when it is empty', async () => {
    await show({ inbox: [] })
    expect(await panel('Inbox').findByText('Nothing to tell you yet.')).toBeTruthy()
  })
})

describe('the profile', () => {
  it('changes only the names typed over, on the device first', async () => {
    const { copy } = await show()
    const save = await screen.findByRole<HTMLButtonElement>('button', { name: 'Save' })
    expect(save.disabled).toBe(true)
    // A handle once chosen stays.
    expect(screen.queryByLabelText('Username')).toBeNull()
    const first = screen.getByLabelText<HTMLInputElement>('First name')
    await userEvent.clear(first)
    await userEvent.type(first, 'Ada')
    await userEvent.click(save)

    await waitFor(async () => expect((await copy.pendingEntries())[0]?.body).toEqual({ first_name: 'Ada' }))
    await waitFor(() => expect(first.value).toBe('Ada'))
    expect(panel('Waiting to be sent').getByText('First name: Ada')).toBeTruthy()
    await waitFor(() => expect(save.disabled).toBe(true))
  })

  it('refuses a name too long, and takes it once shortened', async () => {
    const { copy } = await show()
    const last = await screen.findByLabelText<HTMLInputElement>('Last name')
    await userEvent.clear(last)
    await userEvent.click(last)
    await userEvent.paste('x'.repeat(151))
    await press('Save')
    expect(screen.getByText('Use at most 150 characters.')).toBeTruthy()
    expect(await copy.pendingEntries()).toEqual([])

    await userEvent.type(last, '{Backspace}')
    await press('Save')
    await waitFor(() => expect(screen.queryByText('Use at most 150 characters.')).toBeNull())
  })

  it('offers a handle to somebody with none, and shows blanks for names never given', async () => {
    const bare = { id: 'u1', username: null, first_name: undefined, last_name: undefined, created_at: '2026' }
    const { copy } = await show({ profile: [bare as never] })
    expect(await screen.findByRole('region', { name: 'Profile' })).toBeTruthy()
    for (const label of ['First name', 'Last name', 'Username'])
      expect((await screen.findByLabelText<HTMLInputElement>(label)).value).toBe('')
    await userEvent.type(screen.getByLabelText('First name'), 'Ada')
    await userEvent.type(screen.getByLabelText('Last name'), 'King')
    await press('Save')
    const named = { first_name: 'Ada', last_name: 'King' }
    await waitFor(async () => expect((await copy.pendingEntries())[0]?.body).toEqual(named))
  })

  it('is left out with no name left to change', async () => {
    requirement.current = 'username_only'
    const { copy } = await show()
    await act(() => copy.query('profile'))
    expect(screen.queryByRole('region', { name: 'Profile' })).toBeNull()
  })

  it('is left out until there is one', async () => {
    await show({ profile: [] })
    expect(screen.queryByRole('region', { name: 'Profile' })).toBeNull()
  })
})

describe('what waits', () => {
  const label = (made: Device) => {
    const row = { id: 'p1', labels: ['l1'] } as never
    return made.copy.queueUpdate('users', 'p1', { labels: ['l2'] }, { row, etag: '"1"', label: 'Labels of Bo: VIP' })
  }
  const clash = (made: Device, current: object | null) => {
    made.on.patch = () => new Response(JSON.stringify({ current }), { status: 412, headers: { ETag: '"2"' } })
    return send(made)
  }

  it("names staff's edit by its own words, with the way to the row as it is now", async () => {
    await show({}, label)
    const row = await panel('Waiting to be sent').findByRole('listitem')
    expect(row.textContent).toBe("Labels of Bo: VIPWaiting: takes effect when you're onlineSee it as it is nowCancel")
    expect(screen.getByRole('link', { name: 'See it as it is now' }).getAttribute('href')).toBe('/people/p1')
  })

  it('asks which labels to keep once somebody else changed them', async () => {
    await show({}, async (made) => {
      await label(made)
      await clash(made, { id: 'p1', labels: ['l3'] })
    })
    expect(await screen.findByRole('button', { name: 'Keep mine' })).toBeTruthy()
    expect(screen.getByText('This was changed somewhere else too. Which one do you want to keep?')).toBeTruthy()
  })

  it('offers only to drop a change of what they may no longer see', async () => {
    const { copy } = await show({}, async (made) => {
      await label(made)
      await clash(made, null)
    })
    await screen.findByText("You can no longer see this, so your change can't be sent.")
    expect(screen.queryByRole('button', { name: 'Keep mine' })).toBeNull()
    await press('Discard')
    await waitFor(async () => expect(await copy.pendingEntries()).toEqual([]))
  })

  it('says so when nothing does', async () => {
    await show()
    expect(await panel('Waiting to be sent').findByText('Nothing is waiting.')).toBeTruthy()
    expect(panel('Waiting to be sent').getByText(/^Cancelling stops a change from being sent\./)).toBeTruthy()
    expect(screen.queryByText(/^And /)).toBeNull()
  })

  it.each([
    [true, 0],
    [false, 1],
  ])('cancels one before it is sent: %s', async (cancelled, told) => {
    const { copy } = await show({}, rename)
    const discardPending = vi.fn(async () => cancelled)
    Object.assign(copy, { discardPending })
    const [{ seq }] = await copy.pendingEntries()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(discardPending).toHaveBeenCalledExactlyOnceWith(seq)
    expect(toast.info).toHaveBeenCalledTimes(told)
    if (told) expect(toast.info).toHaveBeenCalledWith("Too late to cancel: it's already being sent.")
  })

  it.each([
    ['Keep the other', 'Grace'],
    ['Keep mine', 'Ada'],
  ])('asks which to keep of two changes to the same name: %s', async (choice, name) => {
    const { copy } = await show(
      { settle: () => ({ status: 412, etag: '"9"', current: { id: 'u1', first_name: 'Grace' } }) },
      async (made) => {
        await rename(made)
        await send(made)
      }
    )
    const row = await panel('Waiting to be sent').findByRole('listitem')
    expect(row.textContent).toContain('First name: yours is "Ada", the other is "Grace"')
    expect(row.textContent).toContain('This was changed somewhere else too. Which one do you want to keep?')
    await press(choice)

    await waitFor(async () => expect((await copy.pendingEntries({ state: 'conflict' })).length).toBe(0))
    expect((await copy.get('profile', 'u1'))?.first_name).toBe(name)
  })

  it.each([
    ['Discard', 0],
    ['Try again', 1],
  ])('says why one was refused, and lets it go or go again: %s', async (choice, waiting) => {
    const { copy } = await show(
      { settle: () => ({ status: 400, errors: { first_name: ['Not that one.'] } }) },
      async (made) => {
        await rename(made)
        await send(made)
      }
    )
    const row = await panel('Waiting to be sent').findByRole('listitem')
    expect(row.textContent).toContain('First name: Ada')
    expect(row.textContent).toContain('Not that one.')
    await press(choice)

    await waitFor(async () => expect((await copy.deadLetters()).length).toBe(0))
    expect(await copy.pendingEntries()).toHaveLength(waiting)
  })

  it('counts every kind there is, less those it lists', async () => {
    const counted = async ({ copy }: Device) =>
      void vi.spyOn(copy, 'pendingCounts').mockResolvedValue({ pending: 10, sending: 20, conflicts: 30, dead: 40 })
    await show({}, counted)
    expect(await screen.findByText('And 100 more.')).toBeTruthy()
    cleanup()
    device!.copy.close()

    // One that waits, one that clashed and one that was refused, all listed.
    let answer: object = { status: 400, errors: {} }
    await show({ settle: () => answer as never }, async (made) => {
      await made.copy.update('inbox', 'n1', { read_at: 'now' })
      await send(made)
      await label(made)
      await clash(made, { id: 'p1', labels: ['l3'] })
      answer = {}
      await rename(made)
    })
    await waitFor(() => expect(panel('Waiting to be sent').getAllByRole('listitem')).toHaveLength(3))
    expect(screen.queryByText(/^And /)).toBeNull()
  })

  it('lists fifty and says how many more there are', async () => {
    const inbox = Array.from({ length: 52 }, (_, at) => ({
      id: `n${at}`,
      read_at: null,
      created_at: new Date(at).toISOString(),
    }))
    await show({ inbox: inbox as never }, async ({ copy }) => {
      for (const { id } of inbox) await copy.update('inbox', id, { read_at: 'now' })
    })
    expect(await screen.findByText('And 2 more.')).toBeTruthy()
    expect(panel('Waiting to be sent').getAllByRole('listitem')).toHaveLength(50)
  })
})

describe('how fresh it is', () => {
  it('says when the copy is from, and brings it up to date once there is internet', async () => {
    writeKept({ user: 'u1', language: 'en', days: 30, synced: Date.parse('2026-01-05T08:30:00Z') })
    const { on, copy, sent } = await show({}, async (made) => {
      await rename(made)
      await made.copy.sync()
    })
    const status = panel("You're offline")
    expect(status.getByText('This is your copy from Jan 5, 2026, 8:30 AM.')).toBeTruthy()
    await press('Update now')
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Could not reach the site. Try again once you have internet.')
    )

    on.line = true
    await press('Update now')
    expect(await screen.findByRole('region', { name: "You're online" })).toBeTruthy()
    expect(sent.map(({ body }) => body)).toContainEqual({ first_name: 'Ada' })
    expect(copy.status().pending).toBe(0)
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Update now' }).disabled).toBe(false)
    )
  })

  it('takes one press at a time', async () => {
    const { copy } = await show()
    let done: () => void = () => {}
    const syncFully = vi.fn(() => new Promise<void>((resolve) => (done = resolve)))
    Object.assign(copy, { syncFully })
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Update now' })
    await userEvent.click(button)
    expect(button.disabled).toBe(true)
    await act(async () => done())
    expect(button.disabled).toBe(false)
  })

  it('says when it was never filled', async () => {
    await show()
    expect(screen.getByText("Your copy hasn't been filled yet.")).toBeTruthy()
    // Nothing to say, so no empty body under the title either.
    const region = screen.getByRole('region', { name: "You're online" })
    expect(region.querySelectorAll('.p-5')).toHaveLength(0)
    expect(screen.queryByRole('link', { name: 'Try that page again' })).toBeNull()
  })

  it.each([
    ['/profile/details?tab=1', '/profile/details?tab=1'],
    ['//elsewhere.test', '/'],
  ])('leads back to the page that could not be reached, on this site only: %s', async (from, href) => {
    window.history.replaceState(null, '', `/offline?from=${encodeURIComponent(from)}`)
    await show()
    expect(screen.getByRole('link', { name: 'Try that page again' }).getAttribute('href')).toBe(href)
  })

  it.each([
    [401, 'You were signed out, so nothing is sent. Sign in again', '/auth/login?next=/offline'],
    [404, 'This page is out of date. Load it again once you have internet.', undefined],
  ])('says why nothing is sent once the site answers %s', async (answers, said, href) => {
    await show({}, async (made) => {
      Object.assign(made.on, { line: true, answers })
      await made.copy.sync()
    })
    expect(screen.getByRole('alert').textContent).toBe(said)
    expect(screen.queryByRole('link', { name: 'Sign in again' })?.getAttribute('href')).toBe(href)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Update now' }).disabled).toBe(true)
  })

  it('shows how far it has come while it runs', async () => {
    const { copy } = await show()
    const progress = vi.spyOn(copy, 'progress')
    const listeners: (() => void)[] = []
    vi.spyOn(copy, 'subscribeProgress').mockImplementation((listener) => {
      listeners.push(listener)
      return () => {}
    })
    cleanup()
    render(<OfflineDesk />)
    for (const [now, said] of [
      [{ phase: 'push', sent: 1, total: 3 }, 'Sending your changes: 1 of 3'],
      [{ phase: 'pull', received: 40, remaining: null }, "Getting what's new: 40 so far"],
    ] as const) {
      progress.mockReturnValue(now)
      act(() => listeners.forEach((listener) => listener()))
      expect(screen.getByRole('status').textContent).toBe(said)
    }
  })
})
