import { NoticePolicyForm } from '@/components/app-admin/NoticePolicyForm'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const ok = () => ({ data: {}, error: undefined, response: new Response(null, { status: 200 }) })
const failed = () => ({ data: undefined, error: {}, response: new Response(null, { status: 500 }) })
const api = { setNoticeChannelPolicy: vi.fn(async (_id: string, _change: object, _key: string) => ok()) }
vi.mock('@/lib/apiClients', () => ({ createApi: () => api }))

const EVERY = ['mandatory', 'default_on', 'default_off', 'never'] as const
const kind = (...changeable: object[]) => ({ id: 'k1', name: 'account_changed', changeable }) as never
const INBOX = { channel: 'inbox', policy: 'default_on', declared: 'default_on', allowed: EVERY }
const PUSH = { channel: 'push', policy: 'never', declared: 'default_on', allowed: ['default_on', 'never'] }
const choice = (channel: string) => screen.getByRole<HTMLSelectElement>('combobox', { name: channel })
const [save, back] = ['Save', 'Back to the default'].map((name) => () => screen.getByRole('button', { name }))

describe('NoticePolicyForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('offers on each channel what the code allows there, from what it is now', () => {
    render(<NoticePolicyForm kind={kind(INBOX, PUSH)} />)

    expect(screen.getByRole('heading', { name: 'Who gets it' })).toBeTruthy()
    expect([...choice('inbox').options].map((option) => option.text)).toEqual([
      'always',
      'on unless turned off',
      'off unless turned on',
      'never',
    ])
    expect([...choice('push').options].map((option) => option.value)).toEqual(['default_on', 'never'])
    expect([choice('inbox').value, choice('push').value]).toEqual(['default_on', 'never'])
    // Only the one that was changed goes back.
    expect(screen.getAllByRole('button', { name: 'Back to the default' })).toHaveLength(1)
  })

  it.each([
    ['mandatory', 'Everybody gets it, also those who turned it off.'],
    ['default_on', 'Everybody gets it except those who turn it off. What people chose before is kept.'],
    ['default_off', 'Only those who turn it on get it. What people chose before is kept.'],
    ['never', 'Nobody gets it, also those who turned it on.'],
  ])('says before saving what %s does to what people chose', async (policy, effect) => {
    render(<NoticePolicyForm kind={kind(INBOX)} />)

    await userEvent.selectOptions(choice('inbox'), policy)

    const described = document.getElementById(choice('inbox').getAttribute('aria-describedby')!)
    expect(described?.textContent).toBe(`${effect} The default is: on unless turned off.`)
    expect(api.setNoticeChannelPolicy).not.toHaveBeenCalled()
  })

  it('saves what was picked, once something was, and reads the page again', async () => {
    render(<NoticePolicyForm kind={kind(INBOX)} />)
    expect(save()).toHaveProperty('disabled', true)

    await userEvent.selectOptions(choice('inbox'), 'never')
    await userEvent.click(save())

    expect(api.setNoticeChannelPolicy).toHaveBeenCalledExactlyOnceWith(
      'k1',
      { channel: 'inbox', policy: 'never' },
      expect.any(String)
    )
    expect(toast.success).toHaveBeenCalledWith('Saved. It applies to what is sent from now on.')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('goes back to what the code says, and shows it once the page has been read again', async () => {
    const { rerender } = render(<NoticePolicyForm kind={kind(PUSH)} />)

    await userEvent.click(back())
    expect(api.setNoticeChannelPolicy).toHaveBeenCalledExactlyOnceWith(
      'k1',
      { channel: 'push', policy: null },
      expect.any(String)
    )
    rerender(<NoticePolicyForm kind={kind({ ...PUSH, policy: 'default_on' })} />)

    expect(choice('push').value).toBe('default_on')
    expect(screen.queryByRole('button', { name: 'Back to the default' })).toBeNull()
  })

  it('says so when saving fails, keeps what was picked, and tries again under the same key until it is done', async () => {
    api.setNoticeChannelPolicy.mockResolvedValueOnce(failed() as never)
    render(<NoticePolicyForm kind={kind(INBOX)} />)
    await userEvent.selectOptions(choice('inbox'), 'never')

    await userEvent.click(save())
    expect(toast.error).toHaveBeenCalledWith("Couldn't save the change.")
    expect(refresh).not.toHaveBeenCalled()
    expect(choice('inbox').value).toBe('never')
    await userEvent.click(save())
    await userEvent.click(save())

    const keys = api.setNoticeChannelPolicy.mock.calls.map(([, , key]) => key)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
  })

  it('takes no second change while one is being saved', async () => {
    let answer = (_: ReturnType<typeof ok>) => {}
    api.setNoticeChannelPolicy.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    render(<NoticePolicyForm kind={kind({ ...PUSH, allowed: EVERY })} />)
    await userEvent.selectOptions(choice('push'), 'mandatory')

    await userEvent.click(save())
    expect([choice('push').disabled, save().hasAttribute('disabled'), back().hasAttribute('disabled')]).toEqual([
      true,
      true,
      true,
    ])
    answer(ok())
    await vi.waitFor(() => expect(choice('push').disabled).toBe(false))
  })
})
