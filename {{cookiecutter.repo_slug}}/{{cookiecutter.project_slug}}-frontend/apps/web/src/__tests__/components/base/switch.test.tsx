import { Switch } from '@/components/base/switch'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

describe('Switch', () => {
  it('is a checkbox drawn as a switch, merging an extra className', () => {
    render(<Switch aria-label="On" className="custom-class" />)

    const toggle = screen.getByRole('checkbox', { name: 'On' })
    expect(toggle.dataset.slot).toBe('switch')
    // The browser's own box gives way to the drawn one.
    expect(toggle.className).toContain('appearance-none')
    expect(toggle.className).toContain('custom-class')
  })

  it('turns on and off as a checkbox does', async () => {
    render(<Switch aria-label="On" />)
    const toggle = screen.getByRole('checkbox', { name: 'On' }) as HTMLInputElement

    await userEvent.click(toggle)
    expect(toggle.checked).toBe(true)
    await userEvent.click(toggle)
    expect(toggle.checked).toBe(false)
  })
})
