import { AgeQuestion } from '@/components/app-auth/AgeQuestion'

import { broadcastSessionCleared } from '@/lib/sessionChannel'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.test' }))
vi.mock('@/lib/sessionChannel', () => ({ LOGIN_PATH: '/auth/login', broadcastSessionCleared: vi.fn() }))
const answerAge = vi.fn()
vi.mock('@/lib/apiClients', () => ({ createApi: () => ({ answerAge }) }))

const answered = (status: number, body: unknown) => ({
  ...(status < 400 ? { data: body } : { error: body }),
  response: new Response(null, { status }),
})

async function enter(user: ReturnType<typeof userEvent.setup>, year = '1985') {
  await user.type(screen.getByLabelText('Day'), '12')
  await user.type(screen.getByLabelText('Month'), '3')
  await user.type(screen.getByLabelText('Year'), year)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('AgeQuestion', () => {
  const assign = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    vi.stubGlobal('location', { ...window.location, assign })
  })

  it('shows the date back before anything is sent, and lets them change it', async () => {
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await enter(user)

    expect(screen.getByRole('status').textContent).toBe('You entered March 12, 1985. Is that your date of birth?')
    await user.click(screen.getByRole('button', { name: 'No, change it' }))
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    expect(answerAge).not.toHaveBeenCalled()
  })

  it('asks for a date when there is none, until one is typed', async () => {
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter your date of birth.')

    await user.type(screen.getByLabelText('Day'), '1')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('goes on once they are old enough', async () => {
    answerAge.mockResolvedValue(answered(200, { account_kept: true }))
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await enter(user)
    await user.click(screen.getByRole('button', { name: "Yes, that's right" }))

    expect(answerAge.mock.calls).toEqual([[{ birth_date: '1985-03-12', time_zone: 'UTC' }]])
    expect(assign.mock.calls).toEqual([['/']])
    expect(window.localStorage.getItem('too-young')).toBeNull()
    expect(broadcastSessionCleared).not.toHaveBeenCalled()
    // The page is leaving: neither button may be pressed twice.
    expect((screen.getByRole('button', { name: "Yes, that's right" }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'No, change it' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('ends at the page that says so when they are too young, in every tab', async () => {
    answerAge.mockResolvedValue(answered(200, { account_kept: false }))
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await enter(user, '2020')
    await user.click(screen.getByRole('button', { name: "Yes, that's right" }))

    expect(assign.mock.calls).toEqual([['/auth/too-young']])
    expect(window.localStorage.getItem('too-young')).not.toBeNull()
    expect(broadcastSessionCleared).toHaveBeenCalledOnce()
  })

  it.each([
    [{ birth_date: ["That isn't a date of birth."] }, "That isn't a date of birth."],
    [{ time_zone: ['Null characters are not allowed.'] }, "We couldn't check that. Try again."],
  ])('asks again from empty fields when it was no date', async (body, message) => {
    answerAge.mockResolvedValue(answered(400, body))
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await enter(user, '1')
    await user.click(screen.getByRole('button', { name: "Yes, that's right" }))

    expect((await screen.findByRole('alert')).textContent).toBe(message)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter your date of birth.')
    expect(assign).not.toHaveBeenCalled()
  })

  it('says so when it could not be checked, and stays to be sent again', async () => {
    answerAge.mockResolvedValue(answered(503, {}))
    const user = userEvent.setup()
    render(<AgeQuestion />)

    await enter(user)
    await user.click(screen.getByRole('button', { name: "Yes, that's right" }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("We couldn't check that. Try again."))
    expect((screen.getByRole('button', { name: "Yes, that's right" }) as HTMLButtonElement).disabled).toBe(false)
  })
})
