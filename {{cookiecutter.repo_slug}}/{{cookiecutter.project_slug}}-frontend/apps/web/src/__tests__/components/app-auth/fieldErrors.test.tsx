import { ChangePasswordForm } from '@/components/app-auth/ChangePasswordForm'
import { ForgotPasswordForm } from '@/components/app-auth/ForgotPasswordForm'
import { LoginForm } from '@/components/app-auth/LoginForm'
import { PhoneField } from '@/components/app-auth/PhoneField'
import { ProveByCodeForm } from '@/components/app-auth/ProveByCodeForm'
import { ProvePasswordForm } from '@/components/app-auth/ProvePasswordForm'
import { ResetPasswordForm } from '@/components/app-auth/ResetPasswordForm'
import { SignupForm } from '@/components/app-auth/SignupForm'

import { refusals } from '@/__tests__/support/refusals'

import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/lib/authOrigin', () => ({ authOrigin: () => 'http://auth.example.test' }))
vi.mock('@/config/phone', () => ({ phoneRequirement: () => 'optional' }))
vi.mock('@/config/names', () => ({ nameRequirement: () => 'username_with_optional_full' }))
afterEach(() => vi.unstubAllGlobals())

const submit = () => fireEvent.submit(document.querySelector('form')!)

describe('a form refused before it is sent', () => {
  it.each([
    ['login', <LoginForm key="f" />, ['login', 'password']],
    ['a forgotten password', <ForgotPasswordForm key="f" />, ['email']],
    ['proving by password', <ProvePasswordForm key="f" next="/" />, ['password']],
    ['changing a password', <ChangePasswordForm key="f" minLength={8} />, ['current_password', 'new_password']],
    ['a new password', <ResetPasswordForm key="f" resetKey="k" minLength={8} />, ['password']],
    ['signing up', <SignupForm key="f" minLength={8} />, ['username', 'email', 'password']],
  ])('reads out each error of %s, tied to its field', async (_case, form, fields) => {
    render(form)
    expect(refusals()).toEqual([])

    submit()

    await screen.findAllByRole('alert')
    expect(refusals().map(([, tied]) => tied)).toEqual(fields.map((field) => [field]))
    expect(refusals().every(([said]) => said.length > 0)).toBe(true)
  })

  it.each([
    ['changing a password', <ChangePasswordForm key="f" minLength={1} />, 'new_password', 'new_password_again'],
    ['a new password', <ResetPasswordForm key="f" resetKey="k" minLength={1} />, 'password', 'password_again'],
  ])('ties a second password that differs to its own field when %s', async (_case, form, first, again) => {
    render(form)
    for (const box of document.querySelectorAll('input')) fireEvent.change(box, { target: { value: `${box.id}-1` } })

    submit()

    await screen.findAllByRole('alert')
    expect(refusals().map(([, tied]) => tied)).toEqual([[again]])
    expect(document.getElementById(first)!.hasAttribute('aria-invalid')).toBe(false)
  })

  it('ties an emailed code to its box', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"status": 200}', { headers: { 'Content-Type': 'application/json' } }))
    )
    render(<ProveByCodeForm recipients={[{ email: 'a@example.test' }] as never} next="/" />)
    fireEvent.click(screen.getByRole('button'))
    await screen.findByRole('textbox')

    submit()

    await screen.findAllByRole('alert')
    expect(refusals().map(([, tied]) => tied)).toEqual([['code']])
  })

  it('reads a phone number’s hint before its error', () => {
    const { rerender } = render(<PhoneField value="" onChange={vi.fn()} />)
    const phone = () => document.getElementById('phone')!
    expect([phone().getAttribute('aria-describedby'), phone().hasAttribute('aria-invalid')]).toEqual([
      'phone-hint',
      false,
    ])

    rerender(<PhoneField value="1" error="Not a number." onChange={vi.fn()} />)

    expect(refusals()).toEqual([['Not a number.', ['phone']]])
    expect(phone().getAttribute('aria-describedby')).toBe('phone-hint phone-error')
  })
})
