import { ManyFilter } from '@/components/app/Filters/ManyFilter'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const push = vi.fn()
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/people',
  useSearchParams: () => new URLSearchParams(search),
}))

const OPTIONS = [
  { value: 'test', label: 'Possible test account' },
  { value: 'partner', label: 'Partner' },
  { value: 'press', label: 'Press' },
]
const WORDS = { none: 'Without a label', some: 'With any label', these: 'With these' }

function open(at = '', props: Partial<React.ComponentProps<typeof ManyFilter>> = {}) {
  search = at
  const all = { name: 'labels', match: 'labels_match', presence: 'labelled', label: 'Labels', anyLabel: 'Everyone' }
  const view = render(<ManyFilter {...all} words={WORDS} options={OPTIONS} {...props} />)
  fireEvent.click(screen.getByRole('button'))
  return view
}

const checked = (role: string) =>
  screen
    .queryAllByRole(role)
    .filter((each) => (each as HTMLInputElement).checked)
    .map((each) => each.closest('label')!.textContent)

describe('ManyFilter', () => {
  beforeEach(() => push.mockClear())

  it.each([
    ['', 'Everyone', 'Everyone'],
    ['labelled=false', 'Without a label', 'Without a label'],
    ['labelled=true', 'With any label', 'With any label'],
    ['labels=press&labels=test', 'With these', 'Possible test account, Press'],
    // Values win over whether there is one, and an unknown value is none.
    ['labels=press&labelled=false', 'With these', 'Press'],
    ['labels=gone', 'Everyone', 'Everyone'],
    ['labelled=perhaps', 'Everyone', 'Everyone'],
  ])('reads %j as %s, and its button says so', (at, mode, summary) => {
    open(at)

    expect(checked('radio')[0]).toBe(mode)
    expect(screen.getByRole('button', { name: `Labels ${summary}` })).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(mode === 'With these' ? 3 : 0)
    expect(screen.getByRole('dialog', { name: 'Labels' })).toBeTruthy()
  })

  it.each([
    ['Without a label', '/people?search=ada&labelled=false'],
    ['With any label', '/people?search=ada&labelled=true'],
    ['Everyone', '/people?search=ada'],
  ])('puts %s in the address, in place of the values', (mode, address) => {
    open('search=ada&labels=test&labels=press&labels_match=all&page=3')

    fireEvent.click(screen.getByRole('radio', { name: mode }))

    expect(push).toHaveBeenCalledExactlyOnceWith(address)
  })

  it('offers the values once asked for, and narrows only when one is ticked', () => {
    open('labelled=true')
    fireEvent.click(screen.getByRole('radio', { name: 'With these' }))
    expect(push).toHaveBeenCalledExactlyOnceWith('/people?')
  })

  it('stays on the values with none ticked yet, until another way is chosen', () => {
    const { rerender } = open()
    fireEvent.click(screen.getByRole('radio', { name: 'With these' }))

    expect(checked('radio')).toEqual(['With these'])
    fireEvent.click(within(screen.getByRole('group', { name: 'With these' })).getByLabelText('Partner'))
    expect(push).toHaveBeenLastCalledWith('/people?labels=partner')

    fireEvent.click(screen.getByRole('radio', { name: 'Everyone' }))
    rerender(
      <ManyFilter name="labels" match="labels_match" label="Labels" anyLabel="All" words={WORDS} options={OPTIONS} />
    )
    expect(checked('radio')).toEqual(['All'])
  })

  it('asks nothing about matching where the endpoint only knows any of them', () => {
    open('labels=test&labels=press&=all', { match: undefined, presence: undefined })
    expect(screen.queryByRole('group', { name: 'Match' })).toBeNull()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Partner' }))

    const [address] = push.mock.lastCall as [string]
    expect(new URLSearchParams(address.split('?')[1]).getAll('labels')).toHaveLength(3)
    expect(address).not.toContain('undefined')
  })

  it('keeps the values open after the last is unticked', () => {
    const { rerender } = open('labels=test')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Possible test account' }))
    expect(push).toHaveBeenCalledExactlyOnceWith('/people?')

    search = ''
    rerender(
      <ManyFilter name="labels" match="labels_match" label="Labels" anyLabel="All" words={WORDS} options={OPTIONS} />
    )
    expect(checked('radio')).toEqual(['With these'])
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
  })

  it('asks for any or all of them only once two are ticked', () => {
    open('labels=test')
    expect(screen.queryByRole('group', { name: 'Which of them' })).toBeNull()
    expect(checked('checkbox')).toEqual(['Possible test account'])

    fireEvent.click(screen.getByRole('checkbox', { name: 'Press' }))
    expect(push).toHaveBeenCalledExactlyOnceWith('/people?labels=test&labels=press')
  })

  it('forgets a match for all in the address while one is ticked', () => {
    open('labels=test&labels_match=all')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Press' }))

    expect(push).toHaveBeenCalledExactlyOnceWith('/people?labels=test&labels=press')
  })

  it('ties its label to the button, and keeps its two sets of choices apart', () => {
    open('labels=test&labels=press')

    const label = screen.getAllByText('Labels').find((each) => each.tagName === 'LABEL') as HTMLLabelElement
    expect(label.control).toBe(screen.getByRole('button', { name: 'Labels Possible test account, Press' }))
    expect(screen.getByRole('group', { name: 'Which of them' })).toBeTruthy()
    const names = screen.getAllByRole('radio').map((each) => (each as HTMLInputElement).name)
    expect(names.every(Boolean)).toBe(true)
    expect(new Set(names.slice(0, 4)).size).toBe(1)
    expect(new Set(names.slice(4)).size).toBe(1)
    expect(names[0]).not.toBe(names[4])
  })

  it('switches between any and all, keeping the values', () => {
    const { unmount } = open('labels=test&labels=press')
    expect(checked('radio')).toEqual(['With these', 'Any of them'])
    fireEvent.click(screen.getByRole('radio', { name: 'All of them' }))
    expect(push).toHaveBeenLastCalledWith('/people?labels=test&labels=press&labels_match=all')
    unmount()

    open('labels=test&labels=press&labels_match=all')
    expect(checked('radio')).toEqual(['With these', 'All of them'])
    fireEvent.click(screen.getByRole('radio', { name: 'Any of them' }))
    expect(push).toHaveBeenLastCalledWith('/people?labels=test&labels=press')
  })

  it('keeps asking for all while two are left, and stops at one', () => {
    const { unmount } = open('labels=test&labels=partner&labels=press&labels_match=all')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Partner' }))
    expect(push).toHaveBeenLastCalledWith('/people?labels=test&labels=press&labels_match=all')
    unmount()

    open('labels=test&labels=press&labels_match=all')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Press' }))
    expect(push).toHaveBeenLastCalledWith('/people?labels=test')
  })

  it('offers no with or without where the list has no such parameter', () => {
    open('labelled=true', { presence: undefined, words: { these: 'In these' } })

    expect(screen.getAllByRole('radio').map((each) => each.closest('label')!.textContent)).toEqual([
      'Everyone',
      'In these',
    ])
    expect(checked('radio')).toEqual(['Everyone'])
    fireEvent.click(screen.getByRole('radio', { name: 'In these' }))
    expect(push).toHaveBeenCalledExactlyOnceWith('/people?labelled=true')
  })
})
