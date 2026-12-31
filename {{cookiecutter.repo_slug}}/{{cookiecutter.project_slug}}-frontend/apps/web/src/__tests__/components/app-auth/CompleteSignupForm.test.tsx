import { CompleteSignupForm } from '@/components/app-auth/CompleteSignupForm'

import { NAME_FIELDS, NAME_LABELS, NAME_REQUIRED_MESSAGES, NAME_TABLE, NAME_VALUES } from '@/__tests__/support/names'
import { refusals } from '@/__tests__/support/refusals'
import type { NameRequirement } from '@/config/names'
import type { Phone } from '@/config/phone'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()
const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
}))

const requirement = vi.hoisted(() => ({ current: 'username_with_optional_full' as NameRequirement }))
vi.mock('@/config/names', () => ({ nameRequirement: () => requirement.current }))

const phone = vi.hoisted(() => ({ current: 'none' as Phone }))
vi.mock('@/config/phone', () => ({
  phoneRequirement: () => phone.current,
}))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('CompleteSignupForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    push.mockClear()
    requirement.current = 'username_with_optional_full'
    phone.current = 'none'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('shows the fixed email and prefills the suggested username', () => {
    render(<CompleteSignupForm email="jane@example.com" suggestedUsername="jane" />)

    expect(screen.getByText(/signed in as jane@example\.com/i)).toBeTruthy()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('jane')
  })

  it('defaults the username field to empty when no suggestion is given', () => {
    render(<CompleteSignupForm email="jane@example.com" />)

    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('')
  })

  it('shows a validation error when the username is empty', async () => {
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Choose a username.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a validation error when the password is too short', async () => {
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" minLength={12} />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('leaves a short password to the server while its minimum is unknown, showing its words', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'password_too_short', param: 'password', message: 'Too short.' }],
      })
    )
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Too short.')).toBeTruthy()
    expect(refusals()).toEqual([['Too short.', ['password']]])
  })

  it('sends the typed username and password alongside the fixed email', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    globalThis.fetch = fetchMock
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    await vi.waitFor(() => expect(push).toHaveBeenCalled())
    // openapi-fetch passes the submission as a Request; the CSRF-priming GET is a plain URL string.
    const postCall = fetchMock.mock.calls.find(([request]) => request instanceof Request)
    const body = await (postCall?.[0] as Request).clone().json()
    expect(body).toEqual({
      username: 'jane',
      first_name: '',
      last_name: '',
      password: 'correct-horse-battery',
      email: 'jane@example.com',
    })
  })

  it('redirects home on a 200 (completed a pending login)', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(push).toHaveBeenCalledWith('/')
    // The screen is leaving, so the button stays shut rather than offering a second submit.
    expect(screen.getByRole('button', { name: 'Finish signing up' })).toHaveProperty('disabled', true)
  })

  it('waits for the address to be confirmed on a 401 with no errors array (mandatory verification)', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(401, { status: 401, data: { flows: [{ id: 'login' }] }, meta: { is_authenticated: false } })
    )
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(push).toHaveBeenCalledWith('/auth/signup-email-sent')
  })

  it('shows a server error message when the username is taken', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'unique', param: 'username', message: 'Already taken.' }] })
    )
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Already taken.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a non-field error that names no particular field', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'throttled', message: 'Try again later.' }] })
    )
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Try again later.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })
  describe.each(NAME_TABLE)('under %s', (name, offered, required) => {
    beforeEach(() => {
      requirement.current = name
    })

    async function submitted(fetchMock: ReturnType<typeof vi.fn>) {
      await vi.waitFor(() => expect(push).toHaveBeenCalled())
      const postCall = fetchMock.mock.calls.find(([request]) => request instanceof Request)
      return (postCall?.[0] as Request).clone().json()
    }

    it('asks for exactly its names, in its order, before the password', () => {
      const { container } = render(<CompleteSignupForm email="jane@example.com" />)

      expect([...container.querySelectorAll('input')].map((input) => input.name)).toEqual([...offered, 'password'])
      for (const field of offered) expect(screen.getByLabelText(NAME_LABELS[field])).toBeTruthy()
    })

    it('refuses exactly the required names left empty', async () => {
      const user = userEvent.setup()
      render(<CompleteSignupForm email="jane@example.com" />)

      await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
      await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

      await vi.waitFor(() => expect(screen.getByText(NAME_REQUIRED_MESSAGES[required[0]])).toBeTruthy())
      for (const field of NAME_FIELDS) {
        expect(screen.queryByText(NAME_REQUIRED_MESSAGES[field]) !== null).toBe(required.includes(field))
      }
      expect(push).not.toHaveBeenCalled()
    })

    it('sends only its names, the suggested handle only where one is asked for', async () => {
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
      )
      globalThis.fetch = fetchMock
      const user = userEvent.setup()
      render(<CompleteSignupForm email="jane@example.com" suggestedUsername="jane" />)

      for (const field of offered) {
        if (field !== 'username') await user.type(screen.getByLabelText(NAME_LABELS[field]), NAME_VALUES[field])
      }
      await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
      await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

      expect(await submitted(fetchMock)).toEqual({
        email: 'jane@example.com',
        password: 'correct-horse-battery',
        ...Object.fromEntries(offered.map((field) => [field, NAME_VALUES[field]])),
      })
    })
  })

  it('asks for no phone number while accounts have none', () => {
    render(<CompleteSignupForm email="jane@example.com" suggestedUsername="jane" />)

    expect(screen.queryByLabelText(/Phone number/)).toBeNull()
  })

  it('sends the number a provider signup needs and goes to its code step', async () => {
    phone.current = 'required'
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse(401, {
        status: 401,
        data: { flows: [{ id: 'verify_phone', is_pending: true }] },
        meta: { is_authenticated: false },
      })
    )
    globalThis.fetch = fetchMock
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" suggestedUsername="jane" />)

    await user.type(screen.getByLabelText('Phone number'), '+14155550123')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/auth/verify-phone'))
    expect(push).toHaveBeenCalledTimes(1)
    const postCall = fetchMock.mock.calls.find(([request]) => request instanceof Request)
    expect(await (postCall?.[0] as Request).clone().json()).toEqual({
      email: 'jane@example.com',
      phone: '+14155550123',
      password: 'correct-horse-battery',
      username: 'jane',
      first_name: '',
      last_name: '',
    })
  })

  it('refuses a provider signup without the number it needs', async () => {
    phone.current = 'required'
    globalThis.fetch = vi.fn()
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" suggestedUsername="jane" />)

    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Enter the number with its + and country code, like +14155550123.')).toBeTruthy()
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
})

describe('CompleteSignupForm, with an age set', () => {
  const originalFetch = globalThis.fetch
  const sent = vi.fn()

  function answering(errors: object[]) {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input as RequestInfo, init)
      if (request.method !== 'POST') return jsonResponse(401, {})
      sent(await request.json())
      return jsonResponse(400, { status: 400, errors })
    }) as never
  }

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
  }

  async function born(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Day'), '3')
    await user.type(screen.getByLabelText('Month'), '7')
    await user.type(screen.getByLabelText('Year'), '2020')
  }

  beforeEach(() => {
    sent.mockClear()
    requirement.current = 'username_with_optional_full'
    phone.current = 'none'
    replace.mockClear()
    window.localStorage.clear()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('sends nothing until a birth date is there', async () => {
    answering([])
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" minimumAge={13} />)

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Enter your date of birth.')
    expect(sent).not.toHaveBeenCalled()
  })

  it('says nothing of a birth date when only something else is wrong', async () => {
    answering([{ code: 'username_taken', param: 'username', message: 'Taken.' }])
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" minimumAge={13} />)

    await fill(user)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect(await screen.findByText('Taken.')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual(['Taken.'])
  })

  it('sends it with the time zone, and leaves for the page that says so when too young', async () => {
    answering([{ code: 'too_young', param: 'birth_date', message: 'No.' }])
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" minimumAge={13} />)

    await fill(user)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    await vi.waitFor(() => expect(replace.mock.calls).toEqual([['/auth/too-young']]))
    expect(sent.mock.calls[0][0]).toMatchObject({ birth_date: '2020-07-03', time_zone: 'UTC' })
  })

  it('asks for one the server turns out to want, and sends none before', async () => {
    answering([{ code: 'required', param: 'birth_date', message: 'Enter your date of birth, please.' }])
    const user = userEvent.setup()
    render(<CompleteSignupForm email="jane@example.com" />)
    expect(screen.queryByRole('group', { name: 'Date of birth' })).toBeNull()

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Enter your date of birth, please.')
    expect(Object.keys(sent.mock.calls[0][0])).not.toContain('birth_date')
    // From now on the form itself wants one.
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))
    expect((await screen.findByText('Enter your date of birth.')).getAttribute('role')).toBe('alert')
    expect(sent).toHaveBeenCalledTimes(1)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Finish signing up' }))
    await vi.waitFor(() => expect(sent.mock.calls[1]?.[0]).toMatchObject({ birth_date: '2020-07-03' }))
  })
})
