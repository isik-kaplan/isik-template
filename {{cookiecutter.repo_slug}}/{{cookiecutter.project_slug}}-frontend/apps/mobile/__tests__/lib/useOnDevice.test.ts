import { useOnDevice } from '@/lib/useOnDevice'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { openCopy, server, startServer, stopServer } from '../../jest/offlineServer'
import { act, renderHook, waitFor } from '@testing-library/react-native'

jest.mock('expo-secure-store', () => jest.requireActual('../../jest/keychain').keychain)

const READ = { read_at: '2026-11-01T00:00:00Z' }
const read = jest.fn((copy: DeviceCopy) => copy.query('inbox'))
const shown = async () => (await renderHook(() => useOnDevice('inbox', read))).result

beforeEach(() => {
  startServer()
  read.mockClear()
})
afterEach(async () => {
  jest.restoreAllMocks()
  await stopServer()
})

it('reads again, waits and leads for a change of its own table alone', async () => {
  const copy = await openCopy()
  const result = await shown()
  await waitFor(() => expect(result.current.data).toHaveLength(1))
  server.sync = 503
  const before = read.mock.calls.length

  await act(() => copy.update('profile', 'u1', { first_name: 'Ada' }))
  await act(async () => void (await waitFor(async () => expect(await copy.pendingEntries()).toHaveLength(1))))
  expect(result.current).toMatchObject({ leads: false, waiting: [] })
  expect(read).toHaveBeenCalledTimes(before)

  await act(() => copy.update('inbox', 'n1', READ))
  await waitFor(() => expect(result.current.waiting.map(({ model }) => model)).toEqual(['inbox']))
  expect(result.current.leads).toBe(true)
  expect(read.mock.calls.length).toBeGreaterThan(before)
})

it('leads after a change that was sent before the screen heard it waits', async () => {
  const copy = await openCopy()
  jest.spyOn(copy, 'update').mockResolvedValue(undefined as never)
  const result = await shown()
  expect(result.current.leads).toBe(false)
  await act(async () => expect(await result.current.change('n1', READ)).toBe(true))
  expect(result.current.leads).toBe(true)
})

it('never leads, nor changes anything, without a copy', async () => {
  const result = await shown()
  await act(async () => result.current.lead(true))
  expect(result.current.leads).toBe(false)
  await act(async () => expect(await result.current.change('n1', READ)).toBe(false))
})
