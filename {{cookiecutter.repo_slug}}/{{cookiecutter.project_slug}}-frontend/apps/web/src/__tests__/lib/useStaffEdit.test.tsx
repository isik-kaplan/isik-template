import { type StaffEdit, useStaffEdit } from '@/lib/useStaffEdit'

import type { DeviceCopy } from '@{{ cookiecutter.repo_slug }}/api/offline'

import { offlineCopy } from '../support/offline'
import { act, renderHook, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
const offline = vi.hoisted(() => ({ copy: null as DeviceCopy | null }))
vi.mock('@/components/app/OfflineProvider', () => ({ useOffline: () => offline }))

const EDIT = {
  model: 'users',
  id: 'p1',
  changes: { labels: ['l2'] },
  row: { id: 'p1', labels: ['l1'] },
  etag: '"1"',
  label: 'Labels of Jane: VIP',
} as unknown as StaffEdit<'users'>
const WORDS = { success: 'Saved.', failure: 'Could not save.' }
const unreachable = () => vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
const answering = (status: number, body: object = {}) =>
  vi.fn(async () => ({
    ...(status < 300 ? { data: body } : { error: body }),
    response: new Response(null, { status }),
  }))

let device: Awaited<ReturnType<typeof offlineCopy>>
beforeEach(async () => {
  vi.clearAllMocks()
  device = await offlineCopy()
  offline.copy = device.copy
})
afterEach(() => device.copy.close())

function hook(onSent = vi.fn()) {
  const { result } = renderHook(() =>
    useStaffEdit(
      [
        { model: 'users', id: 'p0' },
        { model: 'users', id: 'p1' },
      ],
      onSent
    )
  )
  const save = async (send: () => Promise<unknown>, edit = EDIT) => {
    let isSaved: boolean | undefined
    await act(async () => {
      isSaved = await result.current.save(edit, send as never, WORDS)
    })
    return isSaved
  }
  return { result, save, onSent }
}

describe('useStaffEdit', () => {
  it('saves at once where the site answers, against the version the page loaded', async () => {
    const { result, save } = hook()
    const send = answering(200)
    expect(await save(send)).toBe(true)
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ 'If-Match': '"1"' }))
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(result.current.waiting).toBe(false)
    expect(await device.copy.pendingEntries()).toEqual([])
  })

  it('leaves it on the device when nothing answers, and says once it was sent', async () => {
    const { result, save, onSent } = hook()
    expect(await save(unreachable())).toBe(true)

    expect(toast.info).toHaveBeenCalledExactlyOnceWith("Waiting: takes effect when you're online")
    expect(toast.error).not.toHaveBeenCalled()
    expect(await device.copy.pendingEntries()).toMatchObject([
      { model: 'users', id: 'p1', body: { labels: ['l2'] }, etag: '"1"', label: 'Labels of Jane: VIP' },
    ])
    await waitFor(() => expect(result.current.waiting).toBe(true))
    expect(onSent).not.toHaveBeenCalled()

    device.on.line = true
    await act(() => device.copy.sync())
    await waitFor(() => expect(result.current.waiting).toBe(false))
    expect(device.patched).toEqual([{ path: '/v0/users/p1/', body: { labels: ['l2'] }, version: '"1"' }])
    expect(onSent).toHaveBeenCalledOnce()
  })

  it('looks again for other rows, and tells whoever listens by then', async () => {
    device.on.line = false
    const [first, second] = [vi.fn(), vi.fn()]
    const { result, rerender } = renderHook(({ id, onSent }) => useStaffEdit([{ model: 'users', id }], onSent), {
      initialProps: { id: 'p2', onSent: first },
    })
    await act(() => result.current.save(EDIT, unreachable() as never, WORDS))
    expect(result.current.waiting).toBe(false)
    rerender({ id: 'p1', onSent: first })
    await waitFor(() => expect(result.current.waiting).toBe(true))

    rerender({ id: 'p1', onSent: second })
    device.on.line = true
    await act(() => device.copy.sync())
    await waitFor(() => expect(second).toHaveBeenCalledOnce())
    expect(first).not.toHaveBeenCalled()
  })

  it('goes behind what already waits for the same row, whether the site answers or not', async () => {
    const { save } = hook()
    await save(unreachable())
    const send = answering(200)
    expect(await save(send, { ...EDIT, changes: { labels: ['l3'] } as never })).toBe(true)
    expect(send).not.toHaveBeenCalled()
    expect((await device.copy.pendingEntries()).map(({ body }) => body)).toEqual([{ labels: ['l3'] }])

    const other = answering(200)
    await save(other, { ...EDIT, id: 'p2' })
    expect(other).toHaveBeenCalledOnce()
  })

  it('leaves nothing where the site did answer with a refusal', async () => {
    const { save } = hook()
    expect(await save(answering(403, { detail: 'Not yours.' }))).toBe(false)
    expect(toast.error).toHaveBeenCalledExactlyOnceWith('Not yours.')
    expect(await device.copy.pendingEntries()).toEqual([])
  })

  it('says it failed where it can be left nowhere, or against no version', async () => {
    const { save } = hook()
    expect(await save(unreachable(), { ...EDIT, etag: null })).toBe(false)
    expect(toast.error).toHaveBeenCalledExactlyOnceWith('Could not save.')
    expect(await device.copy.pendingEntries()).toEqual([])

    offline.copy = null
    const without = hook()
    expect(await without.save(unreachable())).toBe(false)
    expect(without.result.current.waiting).toBe(false)
    expect(toast.info).not.toHaveBeenCalled()
  })
})
