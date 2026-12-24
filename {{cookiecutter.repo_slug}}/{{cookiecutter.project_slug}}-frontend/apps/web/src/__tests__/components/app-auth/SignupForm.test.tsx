import { SignupForm } from '@/components/app-auth/SignupForm'

import {
  NAME_AUTOCOMPLETE,
  NAME_FIELDS,
  NAME_LABELS,
  NAME_REQUIRED_MESSAGES,
  NAME_TABLE,
  NAME_VALUES,
} from '@/__tests__/support/names'
import type { NameRequirement } from '@/config/names'
import type { Phone } from '@/config/phone'

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const requirement = vi.hoisted(() => ({ current: 'username_with_optional_full' as NameRequirement }))
vi.mock('@/config/names', () => ({ nameRequirement: () => requirement.current }))

const phone = vi.hoisted(() => ({ current: 'none' as Phone }))
vi.mock('@/config/phone', () => ({
  phoneRequirement: () => phone.current,
}))

const push = vi.fn()
const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
}))

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Username'), 'jane')
  await user.type(screen.getByLabelText('Email'), 'jane@example.com')
  await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
  await user.click(screen.getByRole('button', { name: 'Sign up' }))
}

describe('SignupForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    push.mockClear()
    requirement.current = 'username_with_optional_full'
    phone.current = 'none'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('starts every field empty', () => {
    render(<SignupForm />)

    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('')
  })

  it('shows the exact validation message for an empty username, and no other field error', async () => {
    const user = userEvent.setup()
    render(<SignupForm />)

    await user.type(screen.getByLabelText('Email'), 'jane@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Choose a username.')).toBeTruthy()
    expect(screen.queryByText('Enter a valid email address.')).toBeNull()
    expect(screen.queryByText('Use at least 12 characters.')).toBeNull()
  })

  it('shows the exact validation message for an invalid email, and no other field error', async () => {
    const user = userEvent.setup()
    const { container } = render(<SignupForm />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Email'), 'not-an-email')
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
    // Submitted directly: a click would let the browser's type="email" validation intercept it.
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
    expect(screen.queryByText('Choose a username.')).toBeNull()
    expect(screen.queryByText('Use at least 12 characters.')).toBeNull()
  })

  it('shows the exact validation message for a too-short password, and no other field error', async () => {
    const user = userEvent.setup()
    render(<SignupForm minLength={12} />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Email'), 'jane@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy()
    expect(screen.queryByText('Choose a username.')).toBeNull()
    expect(screen.queryByText('Enter a valid email address.')).toBeNull()
  })

  it('leaves a short password to the server while its minimum is unknown, showing its words', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        errors: [{ code: 'password_too_short', param: 'password', message: 'Too short.' }],
      })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await user.type(screen.getByLabelText('Username'), 'jane')
    await user.type(screen.getByLabelText('Email'), 'jane@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Too short.')).toBeTruthy()
  })

  it('redirects to signup-email-sent on a plain 2xx success', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    expect(push).toHaveBeenCalledWith('/auth/signup-email-sent')
    // The screen is leaving, so the button stays shut rather than offering a second submit.
    expect(screen.getByRole('button', { name: 'Sign up' })).toHaveProperty('disabled', true)
  })

  it('treats a 401 pending verify_email flow as success', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(401, {
        status: 401,
        data: { flows: [{ id: 'login' }, { id: 'verify_email', is_pending: true }] },
        meta: { is_authenticated: false },
      })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    expect(push).toHaveBeenCalledWith('/auth/signup-email-sent')
  })

  it('shows a server error message when signup fails outright', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'unique', param: 'email', message: 'Already taken.' }] })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    expect(await screen.findByText('Already taken.')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('does not treat a matching flow as success on a status other than 401', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        status: 400,
        data: { flows: [{ id: 'verify_email', is_pending: true }] },
        meta: { is_authenticated: false },
      })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not sign you up.'))
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a generic error on a 401 with no data key at all', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(401, { status: 401, errors: [{ message: 'Unauthorized.' }] }))
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unauthorized.'))
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a generic error on a 401 whose data has no flows key', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(401, { status: 401, data: {}, meta: { is_authenticated: false } })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not sign you up.'))
    expect(push).not.toHaveBeenCalled()
  })

  it('does not treat a 401 with no pending verify_email flow as success', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(401, { status: 401, data: { flows: [{ id: 'login' }] }, meta: { is_authenticated: false } })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not sign you up.'))
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a refusal that names no field beneath the form', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, { status: 400, errors: [{ code: 'too_many', message: 'Slow down.' }] })
    )
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    expect(await screen.findByText('Slow down.')).toBeTruthy()
  })

  it('falls back to a generic error message when the response has no errors array', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, { status: 400 }))
    const user = userEvent.setup()
    render(<SignupForm />)

    await fillAndSubmit(user)

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not sign you up.'))
  })
  describe.each(NAME_TABLE)('under %s', (name, offered, required) => {
    beforeEach(() => {
      requirement.current = name
    })

    it('asks for exactly its names, in its order, before the email and password', () => {
      const { container } = render(<SignupForm />)

      const inputs = [...container.querySelectorAll('input')]
      expect(inputs.map((input) => input.name)).toEqual([...offered, 'email', 'password'])
      for (const field of offered) {
        const input = screen.getByLabelText(NAME_LABELS[field]) as HTMLInputElement
        expect([input.name, input.value, input.autocomplete]).toEqual([field, '', NAME_AUTOCOMPLETE[field]])
      }
    })

    it('refuses exactly the required names left empty', async () => {
      const user = userEvent.setup()
      render(<SignupForm />)

      await user.type(screen.getByLabelText('Email'), 'jane@example.com')
      await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
      await user.click(screen.getByRole('button', { name: 'Sign up' }))

      await vi.waitFor(() => expect(screen.getByText(NAME_REQUIRED_MESSAGES[required[0]])).toBeTruthy())
      for (const field of NAME_FIELDS) {
        expect(screen.queryByText(NAME_REQUIRED_MESSAGES[field]) !== null).toBe(required.includes(field))
      }
    })

    it('refuses a required name of only spaces', async () => {
      const user = userEvent.setup()
      render(<SignupForm />)

      await user.type(screen.getByLabelText(NAME_LABELS[required[0]]), '   ')
      await user.click(screen.getByRole('button', { name: 'Sign up' }))

      expect(await screen.findByText(NAME_REQUIRED_MESSAGES[required[0]])).toBeTruthy()
    })

    it('sends only its names, with the email and password', async () => {
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(200, { status: 200, data: { user: {} }, meta: { is_authenticated: true } })
      )
      globalThis.fetch = fetchMock
      const user = userEvent.setup()
      render(<SignupForm />)

      for (const field of offered) await user.type(screen.getByLabelText(NAME_LABELS[field]), NAME_VALUES[field])
      await user.type(screen.getByLabelText('Email'), 'jane@example.com')
      await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
      await user.click(screen.getByRole('button', { name: 'Sign up' }))

      await vi.waitFor(() => expect(push).toHaveBeenCalled())
      const postCall = fetchMock.mock.calls.find(([request]) => request instanceof Request)
      const body = await (postCall?.[0] as Request).clone().json()
      expect(body).toEqual({
        email: 'jane@example.com',
        password: 'correct-horse-battery',
        ...Object.fromEntries(offered.map((field) => [field, NAME_VALUES[field]])),
      })
    })
  })

  it('refuses a name longer than the column', async () => {
    const user = userEvent.setup()
    render(<SignupForm />)

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'a'.repeat(151) } })
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Use at most 150 characters.')).toBeTruthy()
  })

  it('asks for no phone number while accounts have none', () => {
    render(<SignupForm />)

    expect(screen.queryByLabelText(/Phone number/)).toBeNull()
  })

  describe('with phone numbers', () => {
    async function signUp(user: ReturnType<typeof userEvent.setup>, number: string) {
      await user.type(screen.getByLabelText('Username'), 'jane')
      await user.type(screen.getByLabelText('Email'), 'jane@example.com')
      if (number) await user.type(screen.getByLabelText(/^Phone number/), number)
      await user.type(screen.getByLabelText('Password'), 'correct-horse-battery')
      await user.click(screen.getByRole('button', { name: 'Sign up' }))
    }

    function sent(fetchMock: ReturnType<typeof vi.fn>) {
      const postCall = fetchMock.mock.calls.find(([request]) => request instanceof Request)
      return (postCall?.[0] as Request).clone().json()
    }

    it('asks for the number between the email and the password, required', () => {
      phone.current = 'required'
      const { container } = render(<SignupForm />)

      const inputs = [...container.querySelectorAll('input')]
      expect(inputs.map((input) => input.name).slice(-3)).toEqual(['email', 'phone', 'password'])
      const input = screen.getByLabelText('Phone number') as HTMLInputElement
      expect([input.type, input.autocomplete, input.value]).toEqual(['tel', 'tel', ''])
      expect(screen.getByText('With its + and country code, like +14155550123.')).toBeTruthy()
      // No refusal yet, so no empty line held open for one.
      expect(container.querySelectorAll('.text-destructive')).toHaveLength(0)
    })

    it('refuses a required number left empty, and one not in E.164', async () => {
      phone.current = 'required'
      globalThis.fetch = vi.fn()
      const user = userEvent.setup()
      render(<SignupForm />)

      await signUp(user, '')
      expect(await screen.findByText('Enter the number with its + and country code, like +14155550123.')).toBeTruthy()

      await user.type(screen.getByLabelText('Phone number'), '0415 555 0123')
      await user.click(screen.getByRole('button', { name: 'Sign up' }))
      expect(screen.getByText('Enter the number with its + and country code, like +14155550123.')).toBeTruthy()
      expect(globalThis.fetch).not.toHaveBeenCalled()
    })

    it('sends the number and goes to the code step allauth says is owed', async () => {
      phone.current = 'required'
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(401, {
          status: 401,
          data: { flows: [{ id: 'login' }, { id: 'verify_phone', is_pending: true }] },
          meta: { is_authenticated: false },
        })
      )
      globalThis.fetch = fetchMock
      const user = userEvent.setup()
      render(<SignupForm />)

      await signUp(user, '+14155550123')

      await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/auth/verify-phone'))
      expect(await sent(fetchMock)).toEqual({
        email: 'jane@example.com',
        phone: '+14155550123',
        password: 'correct-horse-battery',
        username: 'jane',
        first_name: '',
        last_name: '',
      })
    })

    it('labels an optional number so, and sends none when it is left empty', async () => {
      phone.current = 'optional'
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(401, {
          status: 401,
          data: { flows: [{ id: 'verify_email', is_pending: true }] },
          meta: { is_authenticated: false },
        })
      )
      globalThis.fetch = fetchMock
      const user = userEvent.setup()
      render(<SignupForm />)

      await signUp(user, '')

      await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/auth/signup-email-sent'))
      expect(screen.getByLabelText('Phone number (optional)')).toBeTruthy()
      expect(await sent(fetchMock)).not.toHaveProperty('phone')
    })

    it('still refuses an optional number that is not in E.164', async () => {
      phone.current = 'optional'
      globalThis.fetch = vi.fn()
      const user = userEvent.setup()
      render(<SignupForm />)

      await signUp(user, '555-0123')

      expect(await screen.findByText('Enter the number with its + and country code, like +14155550123.')).toBeTruthy()
      expect(globalThis.fetch).not.toHaveBeenCalled()
    })

    it("shows allauth's refusal of the number beneath it", async () => {
      phone.current = 'required'
      globalThis.fetch = vi.fn(async () =>
        jsonResponse(400, { status: 400, errors: [{ code: 'phone_taken', param: 'phone', message: 'Taken.' }] })
      )
      const user = userEvent.setup()
      render(<SignupForm />)

      await signUp(user, '+14155550123')

      expect(await screen.findByText('Taken.')).toBeTruthy()
      expect(push).not.toHaveBeenCalled()
    })
  })
})

describe('SignupForm, with an age set', () => {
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
    await user.type(screen.getByLabelText('Email'), 'jane@example.com')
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
    render(<SignupForm minimumAge={13} />)

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Enter your date of birth.')
    expect(sent).not.toHaveBeenCalled()
  })

  it('says nothing of a birth date when only something else is wrong', async () => {
    answering([{ code: 'username_taken', param: 'username', message: 'Taken.' }])
    const user = userEvent.setup()
    render(<SignupForm minimumAge={13} />)

    await fill(user)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Taken.')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeTruthy()
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual(['Taken.'])
  })

  it('sends it with the time zone, and leaves for the page that says so when too young', async () => {
    answering([{ code: 'too_young', param: 'birth_date', message: 'No.' }])
    const user = userEvent.setup()
    render(<SignupForm minimumAge={13} />)

    await fill(user)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    await vi.waitFor(() => expect(replace.mock.calls).toEqual([['/auth/too-young']]))
    expect(sent.mock.calls[0][0]).toMatchObject({ birth_date: '2020-07-03', time_zone: 'UTC' })
  })

  it('asks for one the server turns out to want, and sends none before', async () => {
    answering([{ code: 'required', param: 'birth_date', message: 'Enter your date of birth, please.' }])
    const user = userEvent.setup()
    render(<SignupForm />)
    expect(screen.queryByRole('group', { name: 'Date of birth' })).toBeNull()

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Enter your date of birth, please.')
    expect(Object.keys(sent.mock.calls[0][0])).not.toContain('birth_date')
    // From now on the form itself wants one.
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    expect((await screen.findByText('Enter your date of birth.')).getAttribute('role')).toBe('alert')
    expect(sent).toHaveBeenCalledTimes(1)
    await born(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await vi.waitFor(() => expect(sent.mock.calls[1]?.[0]).toMatchObject({ birth_date: '2020-07-03' }))
  })
})
