import { BulkActions, BulkSelection, RowBox, SelectAllBox } from '@/components/app/BulkSelection'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const count = (picked: number) => `${picked} picked`

function Listing({ ids, run = vi.fn(async () => true) }: { ids: string[]; run?: (ids: string[]) => Promise<boolean> }) {
  const actions = [
    { label: 'Deactivate', confirm: { title: 'Sure?', description: 'They stop.' }, destructive: true, run },
  ]
  return (
    <BulkSelection ids={ids}>
      <BulkActions count={count} actions={actions} />
      <SelectAllBox label="All" />
      {ids.map((id) => (
        <RowBox key={id} id={id} label={`Pick ${id}`} />
      ))}
    </BulkSelection>
  )
}

const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement

describe('BulkSelection', () => {
  it('shows no actions until a row is picked, then how many are', () => {
    render(<Listing ids={['a', 'b']} />)
    expect(screen.queryByRole('toolbar')).toBeNull()

    fireEvent.click(box('Pick a'))

    expect(screen.getByRole('toolbar').textContent).toContain('1 picked')
    expect([box('All').checked, box('All').indeterminate]).toEqual([false, true])
  })

  it('reads as neither all nor some picked while none is, and as all once every row is', () => {
    render(<Listing ids={['a', 'b']} />)
    expect([box('All').checked, box('All').indeterminate]).toEqual([false, false])
    expect(box('All').className).toBe('size-4 accent-primary')

    fireEvent.click(box('Pick a'))
    fireEvent.click(box('Pick b'))

    expect([box('All').checked, box('All').indeterminate]).toEqual([true, false])
  })

  it('picks every row from the header box, and none from it again', () => {
    render(<Listing ids={['a', 'b']} />)

    fireEvent.click(box('All'))
    expect([box('Pick a').checked, box('Pick b').checked, box('All').checked]).toEqual([true, true, true])

    fireEvent.click(box('All'))
    expect([box('Pick a').checked, box('Pick b').checked]).toEqual([false, false])
  })

  it('unpicks a picked row', () => {
    render(<Listing ids={['a']} />)

    fireEvent.click(box('Pick a'))
    fireEvent.click(box('Pick a'))

    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('has nothing to pick on an empty page', () => {
    render(<Listing ids={[]} />)

    expect(box('All').checked).toBe(false)
  })

  it('forgets a pick whose row has left the page', () => {
    const { rerender } = render(<Listing ids={['a', 'b']} />)
    fireEvent.click(box('Pick a'))

    rerender(<Listing ids={['b']} />)

    expect(screen.queryByRole('toolbar')).toBeNull()
  })

  it('runs an action on the picked rows once confirmed, then picks none', async () => {
    const run = vi.fn(async () => true)
    render(<Listing ids={['a', 'b']} run={run} />)
    fireEvent.click(box('Pick b'))

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(screen.getByText('They stop.')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!)

    await waitFor(() => expect(run).toHaveBeenCalledExactlyOnceWith(['b']))
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())
  })

  it('keeps the rows picked when the action was refused, to try again', async () => {
    const run = vi.fn(async () => false)
    render(<Listing ids={['a', 'b']} run={run} />)
    fireEvent.click(box('Pick b'))

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!)

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect([run.mock.calls, box('Pick b').checked]).toEqual([[[['b']]], true])
  })

  it('marks a destructive action and its confirmation as such, and an ordinary one as ordinary', () => {
    render(
      <BulkSelection ids={['a']}>
        <BulkActions
          count={count}
          actions={[
            { label: 'Delete', confirm: { title: 'Delete?', description: 'Gone.' }, destructive: true, run: vi.fn() },
            { label: 'Export', confirm: { title: 'Export?', description: 'A file.' }, run: vi.fn() },
          ]}
        />
        <RowBox id="a" label="Pick a" />
      </BulkSelection>
    )
    fireEvent.click(box('Pick a'))

    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('bg-destructive')
    expect(screen.getByRole('button', { name: 'Export' }).className).toContain('border-border')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!.className).toContain('bg-destructive')
  })

  it('confirms an ordinary action with an ordinary button', () => {
    render(
      <BulkSelection ids={['a']}>
        <BulkActions
          count={count}
          actions={[{ label: 'Export', confirm: { title: 'Export?', description: 'A file.' }, run: vi.fn() }]}
        />
        <RowBox id="a" label="Pick a" />
      </BulkSelection>
    )
    fireEvent.click(box('Pick a'))

    fireEvent.click(screen.getByRole('button', { name: 'Export' }))

    expect(screen.getAllByRole('button', { name: 'Export' }).at(-1)!.className).toContain('bg-primary')
  })

  it('holds the confirmation while the action runs, and lets the next one run once it is done', async () => {
    let finish: (done: boolean) => void = () => {}
    const run = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)))
    render(<Listing ids={['a', 'b']} run={run} />)
    fireEvent.click(box('Pick a'))
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))

    fireEvent.click(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!)
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!.hasAttribute('disabled')).toBe(true)
    )
    finish(true)
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())

    // The list is hidden from everybody but the dialog until that has closed.
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Pick b' }))
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!.hasAttribute('disabled')).toBe(false)
  })

  it('closes the confirmation unasked on Escape, running nothing', async () => {
    const run = vi.fn(async () => true)
    render(<Listing ids={['a']} run={run} />)
    fireEvent.click(box('Pick a'))
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(run).not.toHaveBeenCalled()
  })

  it('refuses a box outside a selection', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(() => render(<RowBox id="a" label="Pick a" />)).toThrow('Inside a BulkSelection only.')
  })
})
