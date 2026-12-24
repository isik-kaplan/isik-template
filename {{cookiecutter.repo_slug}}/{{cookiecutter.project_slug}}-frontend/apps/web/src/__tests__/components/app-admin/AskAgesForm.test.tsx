import { AskAgesForm } from '@/components/app-admin/AskAgesForm'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.test' }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const askAges = vi.fn()
vi.mock('@/lib/apiClients', () => ({ createApi: () => ({ askAges }) }))

const asking = (fields = {}) => ({ minimum_age: 13, people: 4, day: null, ...fields })
const answered = (status: number, body = {}) => ({
  ...(status < 400 ? { data: body } : { error: body }),
  response: new Response(null, { status }),
})

describe('AskAgesForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('says how many there are and what choosing a day does', () => {
    render(<AskAgesForm asking={asking()} mayChange />)

    expect(screen.getByText("4 accounts don't show that their person is old enough.")).toBeTruthy()
    const day = screen.getByLabelText('Ask them from') as HTMLInputElement
    expect([day.type, day.required, day.value]).toEqual(['date', true, ''])
    expect(document.getElementById(day.getAttribute('aria-describedby') as string)?.textContent).toBe(
      'Nobody who has an account is asked until you choose a day here. Until that day they see a notice. From it on, their account opens only once they give their date of birth, and whoever is too young loses the account and everything in it.'
    )
    expect(screen.queryByText(/They are asked from/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Stop asking' })).toBeNull()
  })

  it('asks them from the day chosen', async () => {
    askAges.mockResolvedValue(answered(200))
    render(<AskAgesForm asking={asking({ people: 1 })} mayChange />)
    expect(screen.getByText("1 account doesn't show that its person is old enough.")).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Ask them from'), { target: { value: '2027-02-01' } })
    await userEvent.click(screen.getByRole('button', { name: 'Ask them' }))

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(askAges.mock.calls).toEqual([['2027-02-01', expect.any(String)]])
    expect(toast.success).toHaveBeenCalledWith('Saved.')
  })

  it('takes it back, with a key of its own each time', async () => {
    askAges.mockResolvedValue(answered(200))
    render(<AskAgesForm asking={asking({ day: '2027-02-01' })} mayChange />)
    expect(screen.getByText('They are asked from February 1, 2027.')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Stop asking' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop asking' }))

    expect(askAges.mock.calls.map(([day]) => day)).toEqual([null, null])
    expect(askAges.mock.calls[0][1]).not.toBe(askAges.mock.calls[1][1])
  })

  it('says so when it was not saved, and sends the same key again', async () => {
    askAges.mockResolvedValue(answered(503))
    render(<AskAgesForm asking={asking({ day: '2027-02-01' })} mayChange />)

    await userEvent.click(screen.getByRole('button', { name: 'Stop asking' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop asking' }))

    expect(toast.error).toHaveBeenCalledWith('Could not save that.')
    expect(refresh).not.toHaveBeenCalled()
    expect(askAges.mock.calls[0][1]).toBe(askAges.mock.calls[1][1])
  })

  it('may not be sent twice at once', async () => {
    askAges.mockReturnValue(new Promise(() => {}))
    render(<AskAgesForm asking={asking({ day: '2027-02-01' })} mayChange />)

    await userEvent.click(screen.getByRole('button', { name: 'Stop asking' }))

    expect((screen.getByRole('button', { name: 'Stop asking' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Ask them' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('only shows it to staff who may not change it', () => {
    render(<AskAgesForm asking={asking({ day: '2027-02-01' })} mayChange={false} />)

    expect(screen.getByText('They are asked from February 1, 2027.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks them on the way back from proving it is you', () =>
    afterProving(async () => {
      askAges.mockResolvedValue(answered(200))
      returningFrom('ages:ask', '2027-02-01', '/settings')
      render(<AskAgesForm asking={asking()} mayChange />)

      await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
      expect(askAges.mock.calls).toEqual([['2027-02-01', expect.any(String)]])
    }))

  it('says there is nobody to ask', () => {
    render(<AskAgesForm asking={asking({ people: 0 })} mayChange />)

    expect(screen.getByText('Everybody with an account has shown they are old enough.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
