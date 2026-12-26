import { DateFilter } from '@/components/app/Filters/DateFilter'

import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

const show = vi.fn()
vi.mock('@/components/app/Filters/useFilterParams', () => ({
  useFilterParams: () => ({ held: (name: string) => (name === 'joined_from' ? '2026-01-02' : ''), show }),
}))

it('shows the day the address bar holds, and puts another there', () => {
  render(<DateFilter name="joined_from" label="Joined from" />)

  const box = screen.getByLabelText('Joined from') as HTMLInputElement
  expect([box.type, box.value]).toEqual(['date', '2026-01-02'])
  fireEvent.change(box, { target: { value: '2026-02-03' } })
  expect(show).toHaveBeenCalledExactlyOnceWith('joined_from', '2026-02-03')
})
