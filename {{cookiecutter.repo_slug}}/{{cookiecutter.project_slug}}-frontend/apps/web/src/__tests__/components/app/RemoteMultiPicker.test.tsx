import { RemoteMultiPicker } from '@/components/app/RemoteMultiPicker'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const LABELS = { placeholder: 'Type', searching: 'Searching', empty: 'None', more: 'More' }
const OPS = { value: 'g1', label: 'ops' }
const SALES = { value: 'g2', label: 'sales' }

function picker(onChange = vi.fn(), chosen = [OPS]) {
  const search = vi.fn(async () => ({ options: [OPS, SALES], hasMore: false }))
  render(
    <RemoteMultiPicker
      label="Groups"
      chosen={chosen}
      onChange={onChange}
      search={search}
      addLabel="Add to a group"
      removeLabel={(name) => `Take out of ${name}`}
      labels={LABELS}
    />
  )
  return { onChange, search }
}

describe('RemoteMultiPicker', () => {
  it('lists what is chosen, and takes one out', () => {
    const { onChange } = picker()

    expect(screen.getByRole('list', { name: 'Groups' }).textContent).toBe('ops')
    fireEvent.click(screen.getByRole('button', { name: 'Take out of ops' }))

    expect(onChange).toHaveBeenCalledExactlyOnceWith([])
  })

  it('adds a row found by searching, by its name', async () => {
    const { onChange } = picker()

    fireEvent.focus(screen.getByRole('combobox', { name: 'Groups' }))
    fireEvent.click(await screen.findByRole('option', { name: 'sales' }))

    await waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith([OPS, SALES]))
  })

  it("adds nothing already chosen, nor the box's own 'add' line", async () => {
    const { onChange } = picker()

    fireEvent.focus(screen.getByRole('combobox', { name: 'Groups' }))
    fireEvent.click(await screen.findByRole('option', { name: 'ops' }))
    fireEvent.focus(screen.getByRole('combobox', { name: 'Groups' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Add to a group' }))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('adds the first row picked while nothing is chosen yet', async () => {
    const { onChange } = picker(vi.fn(), [])

    fireEvent.focus(screen.getByRole('combobox', { name: 'Groups' }))
    fireEvent.click(await screen.findByRole('option', { name: 'sales' }))

    await waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith([SALES]))
  })

  it('searches with the search it is given now, not the one it started with', async () => {
    const props = {
      label: 'Groups',
      chosen: [],
      onChange: vi.fn(),
      addLabel: 'Add to a group',
      removeLabel: (name: string) => `Take out of ${name}`,
      labels: LABELS,
    }
    const first = vi.fn(async () => ({ options: [OPS], hasMore: false }))
    const second = vi.fn(async () => ({ options: [SALES], hasMore: false }))
    const { rerender } = render(<RemoteMultiPicker {...props} search={first} />)

    rerender(<RemoteMultiPicker {...props} search={second} />)
    fireEvent.focus(screen.getByRole('combobox', { name: 'Groups' }))

    await screen.findByRole('option', { name: 'sales' })
    expect(first).not.toHaveBeenCalled()
  })
})
