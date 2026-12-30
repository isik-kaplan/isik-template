import { DayField } from '@/components/app/DayField'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

describe('DayField', () => {
  it('asks for a day, opening on the first there may be, and closes once one is picked', async () => {
    const onPick = vi.fn()
    render(<DayField label="Last day" value="" min="2031-03-30" max="2031-04-02" onPick={onPick} />)
    await userEvent.click(screen.getByRole('button', { name: 'Last day: Pick a day' }))

    expect(screen.getByText('March 2031')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Previous month' }).disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next month' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'April 3, 2031' }).disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'April 2, 2031' }))

    expect(onPick).toHaveBeenCalledExactlyOnceWith('2031-04-02')
    await vi.waitFor(() => expect(screen.queryByText('April 2031')).toBeNull())
  })

  it('says the day it has, and opens on it, with no last day where there is none', async () => {
    render(<DayField label="Last day" value="2031-05-06" min="2031-03-30" onPick={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Last day: May 6, 2031' }))

    expect(screen.getByRole('button', { name: 'May 6, 2031' }).ariaPressed).toBe('true')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next month' }).disabled).toBe(false)
  })
})
