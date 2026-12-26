import { OfflineProvider, useOffline } from '@/components/app/OfflineProvider'

import { deviceCopy } from '@/__tests__/support/offline'
import type { Language } from '@/i18n/config'
import { LanguageProvider } from '@/lib/LanguageContext'
import { SessionProvider } from '@/lib/SessionContext'
import { readKept, writeKept } from '@/lib/offlineKept'
import { chooseToKeep } from '@/lib/storageChoices'

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const path = vi.hoisted(() => ({ current: '/' }))
vi.mock('@/config/public', () => ({ CONFIG: { DOMAIN: 'localhost' } }))
vi.mock('next/navigation', () => ({ usePathname: () => path.current }))
const lib = vi.hoisted(() => ({
  canKeepCopy: vi.fn(() => true),
  dropCopy: vi.fn(),
  openCopy: vi.fn(),
  registerWorker: vi.fn(),
  storeOfflinePage: vi.fn(),
}))
vi.mock('@/lib/offline', () => ({ OFFLINE_PATH: '/offline', ...lib }))

type Device = Awaited<ReturnType<typeof deviceCopy>>
let device: Device
const seen = vi.fn<(letGo: ReturnType<typeof useOffline>['letGo']) => void>()
const letGo = (options?: { ask: boolean }) => seen.mock.lastCall![0](options)
const answers: boolean[] = []
const DAY = 24 * 60 * 60 * 1000
const KEPT = { user: 'u1', language: 'en', days: 30 }

function Inside() {
  const offline = useOffline()
  seen(offline.letGo)
  const without = offline.ready ? 'none' : 'opening'
  return <p data-testid="state">{offline.copy ? 'open' : without}</p>
}
const tree = (user: string | null, days?: number | null, language = 'en') => (
  <SessionProvider session={user ? { user: { id: user, display: user, email: `${user}@x.test` } } : null}>
    <LanguageProvider language={language as Language}>
      <OfflineProvider days={days}>
        <Inside />
      </OfflineProvider>
    </LanguageProvider>
  </SessionProvider>
)
const settles = (state: string) => waitFor(() => expect(screen.getByTestId('state').textContent).toBe(state))
/** Leaves a change in the device, with nowhere to send it. */
const waiting = async () => {
  await device.copy.sync()
  device.on.line = false
  await device.copy.update('profile', 'u1', { first_name: 'Ada' })
}

beforeEach(async () => {
  vi.clearAllMocks()
  answers.length = 0
  path.current = '/'
  device = await deviceCopy()
  lib.canKeepCopy.mockReturnValue(true)
  lib.dropCopy.mockImplementation(async () => window.localStorage.removeItem('offline-copy'))
  lib.openCopy.mockImplementation(async () => device.copy)
  lib.registerWorker.mockResolvedValue(undefined)
  lib.storeOfflinePage.mockResolvedValue(undefined)
})
afterEach(() => {
  device.copy.close()
  window.localStorage.clear()
  document.cookie = 'offline-signed-out=; max-age=0; path=/'
})

describe('somebody signed in', () => {
  it('has their copy filled and kept for as long as the site says, with the page that shows it', async () => {
    const { unmount } = render(tree('u1', 30))
    expect(screen.getByTestId('state').textContent).toBe('opening')
    await settles('open')

    expect(lib.openCopy).toHaveBeenCalledExactlyOnceWith('u1')
    await waitFor(() => expect(readKept()?.synced).toBeGreaterThan(Date.now() - DAY))
    expect(readKept()).toMatchObject(KEPT)
    expect(await device.copy.count('inbox')).toBe(2)
    expect(lib.registerWorker).toHaveBeenCalledOnce()
    await waitFor(() => expect(lib.storeOfflinePage).toHaveBeenCalledExactlyOnceWith('en'))
    expect(lib.dropCopy).not.toHaveBeenCalled()

    const close = vi.spyOn(device.copy, 'close')
    unmount()
    expect(close).toHaveBeenCalledOnce()
  })

  it('keeps what was known of a copy from before, with the days as they are now', async () => {
    writeKept({ ...KEPT, days: 7, page: '2026-01-01' })
    device.on.line = false
    render(tree('u1', 30))
    await settles('open')
    expect(readKept()).toEqual({ ...KEPT, page: '2026-01-01' })
  })

  it("deletes another person's copy first", async () => {
    writeKept({ ...KEPT, user: 'other', synced: 5 })
    device.on.line = false
    render(tree('u1', 30))
    await settles('open')
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('other')
    expect(readKept()).toEqual(KEPT)
  })

  it('has it deleted once working offline is off, and nothing done where there was none', async () => {
    const { unmount } = render(tree('u1', null))
    await settles('none')
    expect(lib.dropCopy).not.toHaveBeenCalled()
    unmount()

    writeKept(KEPT)
    render(tree('u1', null))
    await settles('none')
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('u1')
    expect(lib.openCopy).not.toHaveBeenCalled()
  })

  it('has it deleted once they say not to keep it', async () => {
    render(tree('u1', 30))
    await settles('open')
    act(() => chooseToKeep('offline-copy', false))
    await settles('none')
    expect(lib.dropCopy).toHaveBeenCalledWith('u1')
  })

  it('has it fetched again in a language they changed to, unless something waits in it', async () => {
    writeKept({ ...KEPT, synced: 5 })
    device.on.line = false
    const { unmount } = render(tree('u1', 30, 'tr'))
    await settles('open')
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('u1')
    expect(lib.openCopy).toHaveBeenCalledTimes(2)
    expect(readKept()).toEqual({ ...KEPT, language: 'tr' })
    unmount()

    device = await deviceCopy()
    await waiting()
    lib.dropCopy.mockClear()
    writeKept(KEPT)
    render(tree('u1', 30, 'tr'))
    await settles('open')
    expect(lib.dropCopy).not.toHaveBeenCalled()
    expect(readKept()?.language).toBe('en')
  })

  it.each([
    ['for support or on the admin', () => {}, undefined],
    ['in a browser that has no room for it', () => lib.canKeepCopy.mockReturnValue(false), 30],
  ])('has nothing opened or deleted %s', async (_where, arrange, days) => {
    arrange()
    writeKept({ ...KEPT, user: 'other' })
    render(tree('u1', days))
    await settles('none')
    expect(lib.openCopy).not.toHaveBeenCalled()
    expect(lib.dropCopy).not.toHaveBeenCalled()
  })

  it('goes on without one in a browser that refuses', async () => {
    lib.openCopy.mockRejectedValue(new DOMException('denied'))
    render(tree('u1', 30))
    await settles('none')
  })

  it('closes one that opens after they left the page', async () => {
    let open: (copy: Device['copy']) => void = () => {}
    lib.openCopy.mockReturnValue(new Promise((resolve) => (open = resolve)))
    const close = vi.spyOn(device.copy, 'close')
    const start = vi.spyOn(device.copy, 'start')
    const { unmount } = render(tree('u1', 30))
    await waitFor(() => expect(lib.openCopy).toHaveBeenCalled())
    unmount()
    await act(async () => open(device.copy))
    expect(close).toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
  })

  it('is still opening while a second takes the place of one that never did', async () => {
    const opened: ((copy: Device['copy']) => void)[] = []
    lib.openCopy.mockImplementation(() => new Promise((resolve) => opened.push(resolve)))
    const { rerender } = render(tree('u1', 30))
    await waitFor(() => expect(opened).toHaveLength(1))
    rerender(tree('u1', 20))
    await waitFor(() => expect(opened).toHaveLength(2))
    await act(async () => opened[0](device.copy))
    expect(screen.getByTestId('state').textContent).toBe('opening')
  })

  it('is opening again after having had none', async () => {
    const { rerender } = render(tree('u1', null))
    await settles('none')
    lib.openCopy.mockReturnValue(new Promise(() => {}))
    rerender(tree('u1', 30))
    await waitFor(() => expect(lib.openCopy).toHaveBeenCalled())
    expect(screen.getByTestId('state').textContent).toBe('opening')
  })

  it('keeps a copy past its days, which is brought up to date rather than deleted', async () => {
    writeKept({ ...KEPT, synced: Date.now() - 31 * DAY })
    device.on.line = false
    render(tree('u1', 30))
    await settles('open')
    expect(lib.dropCopy).not.toHaveBeenCalled()
  })

  it('opens nothing once they left while the old copy was being deleted', async () => {
    let deleted: () => void = () => {}
    lib.dropCopy.mockReturnValue(new Promise<void>((resolve) => (deleted = resolve)))
    writeKept({ ...KEPT, user: 'other' })
    const { unmount } = render(tree('u1', 30))
    unmount()
    await act(async () => deleted())
    expect(lib.openCopy).not.toHaveBeenCalled()
  })
})

describe('nobody signed in', () => {
  it('sees the copy on the offline page only, and has it left alone elsewhere', async () => {
    writeKept(KEPT)
    const { unmount } = render(tree(null, null))
    await settles('none')
    expect(lib.openCopy).not.toHaveBeenCalled()
    unmount()

    path.current = '/offline'
    render(tree(null, null, 'tr'))
    await settles('open')
    expect(lib.openCopy).toHaveBeenCalledExactlyOnceWith('u1')
    expect(lib.storeOfflinePage).not.toHaveBeenCalled()
    expect(lib.dropCopy).not.toHaveBeenCalled()
  })

  it('has none to see where none is kept', async () => {
    path.current = '/offline'
    render(tree(null, null))
    await settles('none')
    expect(lib.openCopy).not.toHaveBeenCalled()
  })

  it.each([
    ['is deleted', 31, false, 'none', 1],
    ['stays while something waits in it', 31, true, 'open', 0],
    ['stays until then', 29, false, 'open', 0],
  ])('a copy past its days %s', async (_what, days, waits, state, dropped) => {
    path.current = '/offline'
    if (waits) await waiting()
    writeKept({ ...KEPT, synced: Date.now() - days * DAY })
    render(tree(null, null))
    await settles(state)
    expect(lib.dropCopy).toHaveBeenCalledTimes(dropped)
  })
})

describe('somebody who signed out on the other host', () => {
  const signedOut = () => {
    document.cookie = 'offline-signed-out=u1; path=/'
  }

  it.each(['/', '/offline'])('has their copy deleted here too, at %s', async (at) => {
    path.current = at
    writeKept({ ...KEPT, synced: Date.now() })
    signedOut()
    render(tree(null, null))
    await settles('none')
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('u1')
  })

  it.each([
    ['/', 'none'],
    ['/offline', 'open'],
  ])('keeps it while something waits in it, shown on its own page only: %s', async (at, state) => {
    path.current = at
    await waiting()
    const close = vi.spyOn(device.copy, 'close')
    writeKept({ ...KEPT, synced: Date.now() })
    signedOut()
    render(tree(null, null))
    await settles(state)
    expect(lib.dropCopy).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledTimes(state === 'none' ? 1 : 0)
  })

  it('has it kept again once back', async () => {
    writeKept(KEPT)
    signedOut()
    render(tree('u1', 30))
    await settles('open')
    expect(document.cookie).not.toContain('offline-signed-out')
    expect(lib.dropCopy).not.toHaveBeenCalled()
  })

  it.each([
    ['with a copy here', 30, true, true],
    ['with none here yet', 30, false, true],
    ['where nobody may keep one', null, false, false],
  ])('is known to the other host %s', async (_which, days, holds, told) => {
    render(tree('u1', days))
    await settles(days ? 'open' : 'none')
    if (!holds) window.localStorage.clear()
    await act(() => letGo())
    expect(document.cookie.includes('offline-signed-out=u1')).toBe(told)
  })
})

describe('letting go', () => {
  const go = async (options?: { ask: boolean }) => {
    await act(async () => void letGo(options).then((gone) => answers.push(gone)))
  }

  it('deletes a copy with nothing waiting at once', async () => {
    render(tree('u1', 30))
    await settles('open')
    await go()
    await waitFor(() => expect(answers).toEqual([true]))
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('u1')
    await settles('none')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks before losing what waits, and keeps it all unless told to go on', async () => {
    await waiting()
    writeKept(KEPT)
    render(tree('u1', 30))
    await settles('open')
    await go()
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain("1 change hasn't been sent")
    expect(dialog.textContent).toContain('the changes waiting in it are lost.')
    await userEvent.click(screen.getByRole('button', { name: 'Keep them' }))
    await waitFor(() => expect(answers).toEqual([false]))
    expect(lib.dropCopy).not.toHaveBeenCalled()

    await go()
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(answers).toEqual([false, false]))

    await go()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete and go on' }))
    await waitFor(() => expect(answers).toEqual([false, false, true]))
    expect(lib.dropCopy).toHaveBeenCalledExactlyOnceWith('u1')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it.each(['pending', 'sending', 'conflicts', 'dead'])('asks about a change that is %s', async (state) => {
    writeKept(KEPT)
    render(tree('u1', 30))
    await settles('open')
    const none = { pending: 0, sending: 0, conflicts: 0, dead: 0 }
    vi.spyOn(device.copy, 'pendingCounts').mockResolvedValue({ ...none, [state]: 1 })
    await go()
    expect((await screen.findByRole('dialog')).textContent).toContain("1 change hasn't been sent")
  })

  it('asks nothing where there is nothing to decide', async () => {
    await waiting()
    writeKept(KEPT)
    render(tree('u1', 30))
    await settles('open')
    await go({ ask: false })
    await waitFor(() => expect(answers).toEqual([true]))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never stands in the way with no copy, or one that cannot be deleted', async () => {
    render(tree('u1', undefined))
    await go()
    await waitFor(() => expect(answers).toEqual([true]))
    expect(lib.dropCopy).not.toHaveBeenCalled()

    writeKept(KEPT)
    lib.dropCopy.mockRejectedValue(new Error('blocked'))
    await go()
    await waitFor(() => expect(answers).toEqual([true, true]))
  })

  it('has nothing to let go of outside the provider', async () => {
    render(<Inside />)
    expect(screen.getByTestId('state').textContent).toBe('opening')
    expect(await letGo()).toBe(true)
  })
})
