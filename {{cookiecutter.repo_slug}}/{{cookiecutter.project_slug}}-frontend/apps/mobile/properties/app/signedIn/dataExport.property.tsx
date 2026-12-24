import DataExport from '@/app/(authenticated)/profile/data-export'
import { LOOK_AGAIN_MS } from '@/lib/useDataExport'

import { held, json, serve } from '../../support/signedIn/server'
import { locked } from '../../support/store'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Directory, File } from 'expo-file-system'
import fc from 'fast-check'
import { Platform, Share } from 'react-native'

const STANDING = '/v0/users/me/data-export/'
const when = fc
  .date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString())
const copy = fc.record({
  id: fc.uuid(),
  status: fc.constantFrom('queued', 'building', 'ready', 'failed'),
  by_staff: fc.boolean(),
  created_at: when,
  ready_at: when,
  expires_at: when,
})
const standing = fc.record({
  enabled: fc.boolean(),
  keep_days: fc.integer({ min: 1, max: 90 }),
  next_at: fc.option(when, { nil: null }),
  exports: fc.uniqueArray(copy, { selector: (each) => each.id, maxLength: 3 }),
})
const at = '2026-12-01T10:00:00.000Z'
const one = (status: string, byStaff = false) => ({
  id: '0193d0c0-0000-7000-8000-000000000001',
  status,
  by_staff: byStaff,
  created_at: at,
  ready_at: at,
  expires_at: at,
})
const ON = { enabled: true, keep_days: 7, next_at: null, exports: [] as object[] }
const shut = (testID: string) => screen.getByTestId(testID).props.accessibilityState.disabled

describe('the data export screen', () => {
  it('offers asking only when it would be let, and each ready one to save', async () => {
    await fc.assert(
      fc.asyncProperty(standing, async (drawn) => {
        serve(() => json(200, drawn))
        const view = await render(<DataExport />)
        await waitFor(() => expect(screen.getByTestId('data-export')).toBeTruthy())
        const preparing = drawn.exports.some(({ status }) => status === 'queued' || status === 'building')

        expect(screen.queryByTestId('data-export-ask') !== null).toBe(drawn.enabled)
        if (drawn.enabled) expect(shut('data-export-ask')).toBe(preparing || drawn.next_at !== null)
        expect(screen.queryByTestId('data-export-next') !== null).toBe(
          drawn.enabled && drawn.next_at !== null && !preparing
        )
        for (const each of drawn.exports) {
          expect(screen.queryByTestId(`data-export-save-${each.id}`) !== null).toBe(each.status === 'ready')
          const asked = screen.getByTestId(`data-export-asked-${each.id}`).props.children as string
          expect(asked.startsWith('Prepared for you by staff')).toBe(each.by_staff)
        }
        await view.unmount()
      }),
      // Every way it can stand, whatever the seed draws.
      {
        examples: [
          [{ ...ON, next_at: at, exports: [one('ready', true)] }],
          [{ ...ON, exports: [one('failed')] }],
          [{ ...ON, next_at: at, exports: [one('building')] }],
          [{ ...ON, exports: [one('queued')] }],
          [{ ...ON, enabled: false }],
        ] as never,
      }
    )
  })

  it('looks again while one is being prepared', async () => {
    let asked = 0
    serve(() => json(200, { ...ON, exports: [one((asked += 1) === 1 ? 'queued' : 'failed')] }))
    const view = await render(<DataExport />)
    await waitFor(() => expect(asked).toBe(2), { timeout: LOOK_AGAIN_MS * 2 })
    await view.unmount()
  }, 15_000)

  it('asks once, then looks again unless it failed', async () => {
    for (const status of [202, 409, 500]) {
      const calls = serve((call) => (call.method === 'POST' ? json(status, {}) : json(200, ON)))
      const view = await render(<DataExport />)
      await waitFor(() => expect(screen.getByTestId('data-export-ask')).toBeTruthy())

      await fireEvent.press(screen.getByTestId('data-export-ask'))

      await waitFor(() => expect(shut('data-export-ask')).toBe(false))
      const [asked] = calls.filter((call) => call.method === 'POST')
      expect([asked.path, Boolean(asked.headers.get('Idempotency-Key'))]).toEqual([STANDING, true])
      expect(calls.filter((call) => call.method === 'GET')).toHaveLength(status === 500 ? 1 : 2)
      expect(screen.queryByTestId('data-export-error') !== null).toBe(status === 500)
      await view.unmount()
    }
  })

  it('shows nothing when it is not told, or told too late', async () => {
    serve(() => json(503, {}))
    const view = await render(<DataExport />)
    await new Promise((settle) => setTimeout(settle, 0))
    expect(screen.getByTestId('data-export-loading')).toBeTruthy()
    await view.unmount()

    const answer = held<Response>()
    serve(() => answer.promise)
    const gone = await render(<DataExport />)
    await gone.unmount()
    answer.release(json(200, ON))
    await new Promise((settle) => setTimeout(settle, 0))
    expect(screen.queryByTestId('data-export')).toBeNull()
  })
})

describe('the data export screen on a phone whose keychain is locked', () => {
  afterEach(() => {
    locked.current = false
  })

  it('says nothing true of it, and that it could not ask', async () => {
    locked.current = true
    serve(() => json(200, ON))
    const view = await render(<DataExport />)
    await new Promise((settle) => setTimeout(settle, 0))
    expect(screen.getByTestId('data-export-loading')).toBeTruthy()
    await view.unmount()

    locked.current = false
    await render(<DataExport />)
    await waitFor(() => expect(screen.getByTestId('data-export-ask')).toBeTruthy())
    locked.current = true
    await fireEvent.press(screen.getByTestId('data-export-ask'))
    await waitFor(() => expect(screen.getByTestId('data-export-error')).toBeTruthy())
  })
})

describe('saving a copy', () => {
  const os = Platform.OS
  afterEach(() => {
    Platform.OS = os
    jest.restoreAllMocks()
  })

  // Each phone, and each way its own sheet or picker can end, or the download before it.
  it.each([
    ['ios', 'shared', undefined],
    ['android', 'saved', 'saved'],
    ['android', 'closed', undefined],
    ['android', 'broken', 'error'],
    ['ios', 'not downloaded', 'error'],
  ] as const)('on %s, %s', async (phone, end, told) => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), async (id) => {
        Platform.OS = phone
        const deleted = jest.fn()
        const copied = jest.fn(async () => undefined)
        const kept = { exists: end !== 'not downloaded', delete: deleted, copy: copied }
        const download = jest.fn(async (_url: string, file: object) => {
          Object.assign(file, kept)
          if (end === 'not downloaded') throw new Error('404')
        })
        Object.assign(File, { downloadFileAsync: download })
        const share = jest
          .spyOn(Share, 'share')
          .mockResolvedValue({ action: Share.sharedAction, activityType: undefined })
        const refused = Object.assign(new Error(end), end === 'closed' ? { code: 'ERR_PICKER_CANCELLED' } : {})
        const pickDirectoryAsync = async () => {
          if (end !== 'saved') throw refused
          return {}
        }
        Object.assign(Directory, { pickDirectoryAsync })
        serve(() => json(200, { ...ON, exports: [{ ...one('ready'), id }] }))
        const view = await render(<DataExport />)
        await waitFor(() => expect(screen.getByTestId(`data-export-save-${id}`)).toBeTruthy())

        await fireEvent.press(screen.getByTestId(`data-export-save-${id}`))

        await waitFor(() => expect(shut(`data-export-save-${id}`)).toBe(false))
        expect(download.mock.calls[0][0]).toMatch(new RegExp(`${STANDING}${id}/download/$`))
        expect(share).toHaveBeenCalledTimes(end === 'shared' ? 1 : 0)
        expect(copied).toHaveBeenCalledTimes(end === 'saved' ? 1 : 0)
        expect(deleted).toHaveBeenCalledTimes(end === 'not downloaded' ? 0 : 1)
        expect(screen.queryByTestId('data-export-saved') !== null).toBe(told === 'saved')
        expect(screen.queryByTestId('data-export-error') !== null).toBe(told === 'error')
        await view.unmount()
        share.mockRestore()
      }),
      { numRuns: 2 }
    )
  })

  it('says nothing of one that ends after the screen has gone', async () => {
    let end: () => void = () => undefined
    Object.assign(File, { downloadFileAsync: () => new Promise((_, fail) => (end = () => fail(new Error('404')))) })
    serve(() => json(200, { ...ON, exports: [one('ready')] }))
    const view = await render(<DataExport />)
    await waitFor(() => expect(screen.getByText('Download')).toBeTruthy())
    fireEvent.press(screen.getByText('Download'))
    await new Promise((settle) => setTimeout(settle, 0))
    await view.unmount()
    end()
    await new Promise((settle) => setTimeout(settle, 0))
    expect(screen.queryByTestId('data-export-error')).toBeNull()
  })
})
