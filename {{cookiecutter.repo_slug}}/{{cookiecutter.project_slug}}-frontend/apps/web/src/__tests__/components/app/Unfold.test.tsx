import { useState } from 'react'

import { Unfold } from '@/components/app/Unfold'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

function Example({ description, variant }: Pick<Parameters<typeof Unfold>[0], 'description' | 'variant'>) {
  const [open, setOpen] = useState(false)
  return (
    <Unfold
      label="Add"
      title="Add a thing"
      description={description}
      open={open}
      onOpenChange={setOpen}
      submit={<button type="button">Save</button>}
      variant={variant}
    >
      <input aria-label="Name" />
    </Unfold>
  )
}

describe('Unfold', () => {
  it('shows its button alone until pressed, then the form it names and controls, and folds it away again', async () => {
    const { container } = render(<Example description="It starts empty." />)
    const button = screen.getByRole('button', { name: 'Add' })
    expect([button.getAttribute('aria-expanded'), button.getAttribute('aria-controls')]).toEqual(['false', null])
    expect(button.className).toContain('border-border')
    expect(button.className).not.toContain('bg-primary')
    expect(button.querySelector('svg')!.getAttribute('class')).not.toContain('rotate-180')
    expect(container.querySelector('[data-unfolded]')).toBeNull()

    await userEvent.click(button)

    const form = screen.getByRole('region', { name: 'Add a thing' })
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.getAttribute('aria-controls')).toBe(form.id)
    expect(button.querySelector('svg')!.getAttribute('class')).toContain('size-4 rotate-180')
    // What its headings make room for, on a line of its own under them.
    expect(form.hasAttribute('data-unfolded')).toBe(true)
    expect(form.className).toContain('order-last flex basis-full')
    expect(within(form).getByText('It starts empty.').tagName).toBe('P')
    expect(within(form).getByLabelText('Name')).toBeTruthy()
    expect(
      within(form)
        .getAllByRole('button')
        .map((each) => each.textContent)
    ).toEqual(['Save', 'Cancel'])

    await userEvent.click(button)
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('cancels back to its button', async () => {
    const { container } = render(<Example variant="default" />)
    const button = screen.getByRole('button', { name: 'Add' })
    expect(button.className).toContain('bg-primary')
    await userEvent.click(button)
    expect(container.querySelector('p')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('region')).toBeNull()
    expect(document.activeElement).toBe(button)
  })
})
