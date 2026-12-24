import { FieldError, refusedBy } from '@/components/base/field-error'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('FieldError', () => {
  it('reads out what is wrong, named after its field, in the look it is given', () => {
    render(
      <FieldError field="email" className="px-5 text-xs">
        Required.
      </FieldError>
    )

    const alert = screen.getByRole('alert')
    expect([alert.tagName, alert.id, alert.textContent]).toEqual(['P', 'email-error', 'Required.'])
    expect(alert.className).toBe('text-destructive px-5 text-xs')
  })

  it('has no id of its own when it is about the whole form', () => {
    render(<FieldError>Not like that.</FieldError>)

    expect(screen.getByRole('alert').hasAttribute('id')).toBe(false)
    expect(screen.getByRole('alert').className).toBe('text-sm text-destructive')
  })

  it('draws nothing while nothing is wrong', () => {
    const { container } = render(<FieldError field="email">{undefined}</FieldError>)

    expect(container.innerHTML).toBe('')
  })
})

describe('refusedBy', () => {
  it.each([
    ['nothing', undefined, undefined, { 'aria-describedby': undefined }],
    ['a hint alone', undefined, 'email-hint', { 'aria-describedby': 'email-hint' }],
    ['an error', ['Required.'], undefined, { 'aria-invalid': true, 'aria-describedby': 'email-error' }],
    ['both', 'Required.', 'email-hint', { 'aria-invalid': true, 'aria-describedby': 'email-hint email-error' }],
  ])('ties a field to %s', (_case, error, hint, tied) => {
    expect(refusedBy('email', error, hint)).toEqual(tied)
  })
})
