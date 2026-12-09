import { SearchFilter } from '@/components/app/Filters/SearchFilter'

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const show = vi.fn()
let held = ''
vi.mock('@/components/app/Filters/useFilterParams', () => ({ useFilterParams: () => ({ held: () => held, show }) }))

describe('SearchFilter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    show.mockClear()
    held = ''
  })
  afterEach(() => vi.useRealTimers())

  it('starts from what the address bar holds, and sends nothing while it is unchanged', () => {
    held = 'ada'
    render(<SearchFilter name="search" label="Search" placeholder="Name" />)

    const box = screen.getByLabelText('Search') as HTMLInputElement
    expect([box.value, box.placeholder, box.id]).toEqual(['ada', 'Name', 'filter-search'])
    act(() => vi.advanceTimersByTime(1000))
    expect(show).not.toHaveBeenCalled()
  })

  it('writes what was typed, trimmed, once typing pauses', () => {
    render(<SearchFilter name="search" label="Search" />)

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' ad' } })
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' ada ' } })
    act(() => vi.advanceTimersByTime(299))
    expect(show).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))

    expect(show).toHaveBeenCalledExactlyOnceWith('search', 'ada')
  })

  it('sends nothing when what was typed differs from the address bar only by spaces', () => {
    held = 'ada'
    render(<SearchFilter name="search" label="Search" />)

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'ada ' } })
    act(() => vi.advanceTimersByTime(1000))

    expect(show).not.toHaveBeenCalled()
  })
})
