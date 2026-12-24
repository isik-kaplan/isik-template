import { Input } from '@/components/base/input'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('Input', () => {
  it('applies its base styling and merges an extra className', () => {
    render(<Input aria-label="name" className="custom-class" />)

    const input = screen.getByLabelText('name')
    expect(input.className).toContain('rounded-none')
    expect(input.className).toContain('custom-class')
  })

  it('shows the given errorText below the field', () => {
    render(<Input aria-label="name" errorText="Required." />)

    const input = screen.getByLabelText('name')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Required.')
    expect(alert.className).toBe('text-destructive mt-1.5 text-xs whitespace-pre-line')
    // Tied by an id of its own where the field has none.
    expect(alert.id).toMatch(/.-error$/)
    expect([input.getAttribute('aria-invalid'), input.getAttribute('aria-describedby')]).toEqual(['true', alert.id])
  })

  it('names the errorText after the field and reads it after the hint', () => {
    render(<Input id="email" aria-label="name" aria-describedby="email-hint" errorText="Required." />)

    expect(screen.getByRole('alert').id).toBe('email-error')
    expect(screen.getByLabelText('name').getAttribute('aria-describedby')).toBe('email-hint email-error')
  })

  it('keeps what ties it to an error drawn elsewhere', () => {
    render(<Input aria-label="name" aria-invalid aria-describedby="elsewhere" />)

    const input = screen.getByLabelText('name')
    expect([input.getAttribute('aria-invalid'), input.getAttribute('aria-describedby')]).toEqual(['true', 'elsewhere'])
  })

  it('shows no error text when none is given', () => {
    render(<Input aria-label="name" />)

    expect(screen.queryByText('Required.')).toBeNull()
  })
})
