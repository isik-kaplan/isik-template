import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/base/select'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

function Pick({ onValueChange = () => {} }: { onValueChange?: (value: unknown) => void }) {
  return (
    <Select value="a" onValueChange={onValueChange}>
      <SelectTrigger aria-label="Letter" className="trigger">
        A
      </SelectTrigger>
      <SelectContent className="content">
        <SelectItem value="a" className="item">
          Alpha
        </SelectItem>
        <SelectItem value="b">Bravo</SelectItem>
      </SelectContent>
    </Select>
  )
}

describe('Select', () => {
  it('is a trigger with a chevron, taking the classes it is given', () => {
    render(<Pick />)

    const trigger = screen.getByRole('combobox', { name: 'Letter' })
    expect(trigger.dataset.slot).toBe('select-trigger')
    expect(trigger.className).toContain('h-8 w-fit')
    expect(trigger.className).toContain('trigger')
    expect(trigger.querySelector('svg')?.getAttribute('class')).toContain('size-3.5')
  })

  it('lists its items once opened, ticks the chosen one, and answers the one picked', async () => {
    const picked = vi.fn()
    render(<Pick onValueChange={picked} />)

    await userEvent.click(screen.getByRole('combobox', { name: 'Letter' }))

    const alpha = await screen.findByRole('option', { name: 'Alpha' })
    const content = document.querySelector('[data-slot="select-content"]') as HTMLElement
    expect(content.className).toContain('bg-popover')
    expect(content.className).toContain('content')
    expect(alpha.dataset.slot).toBe('select-item')
    expect(alpha.className).toContain('item')
    expect(alpha.className).toContain('cursor-pointer')
    expect(alpha.querySelector('svg')?.getAttribute('class')).toContain('size-3.5')
    expect(screen.getByRole('option', { name: 'Bravo' }).querySelector('svg')).toBeNull()

    await userEvent.click(screen.getByRole('option', { name: 'Bravo' }))
    expect(picked).toHaveBeenCalledWith('b', expect.anything())
  })
})
