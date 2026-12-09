import { LibraryPicker } from '@/components/app/LibraryPicker'

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const image = (id: string) => ({ id, name: `${id}.png`, alt: '', url: `https://api.test/${id}` })

describe('LibraryPicker', () => {
  it('asks for nothing until opened, then lists the images found, a page at a time', async () => {
    const find = vi.fn(async (_search: string, page: number) => ({ images: [image(`p${page}`)], pages: 2 }))
    render(<LibraryPicker find={find} onPick={vi.fn()} />)
    expect(find).not.toHaveBeenCalled()

    const opener = screen.getByRole('button', { name: 'From library' })
    expect([opener.getAttribute('aria-label'), opener.getAttribute('title')]).toEqual(['From library', 'From library'])
    await userEvent.click(opener)
    expect(screen.getByRole('dialog', { name: 'From library' })).toBeTruthy()
    const search = screen.getByRole('textbox')
    expect([search.getAttribute('aria-label'), search.getAttribute('placeholder')]).toEqual([
      'Search by name',
      'Search by name',
    ])
    // Not "nothing matches" before the answer, nor once it has images.
    expect(screen.queryByText('No image matches.')).toBeNull()
    await screen.findByText('p1.png')
    expect(screen.queryByText('No image matches.')).toBeNull()
    expect(screen.getByText('Page 1 of 2')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true)

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('p2.png')
    expect(screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    await screen.findByText('p1.png')
  })

  it('searches by name from the first page again, and says when nothing matches', async () => {
    const find = vi.fn(async (search: string) => ({ images: search ? [] : [image('a')], pages: 1 }))
    render(<LibraryPicker find={find} onPick={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'From library' }))
    await screen.findByText('a.png')
    // One page: no paging.
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()

    await userEvent.type(screen.getByRole('textbox', { name: 'Search by name' }), 'z')

    await screen.findByText('No image matches.')
    expect(find).toHaveBeenLastCalledWith('z', 1)
  })

  it('hands back the image picked, and closes', async () => {
    const onPick = vi.fn()
    render(<LibraryPicker find={async () => ({ images: [image('a')], pages: 1 })} onPick={onPick} />)
    await userEvent.click(screen.getByRole('button', { name: 'From library' }))

    await userEvent.click(await screen.findByRole('button', { name: 'a.png' }))

    expect(onPick).toHaveBeenCalledWith(image('a'))
    await waitFor(() => expect(screen.queryByText('a.png')).toBeNull())
  })

  it("keeps a slower answer to an older search from replacing a newer one's", async () => {
    const answers: Record<string, (value: { images: ReturnType<typeof image>[]; pages: number }) => void> = {}
    const find = vi.fn(
      (search: string) =>
        new Promise<{ images: ReturnType<typeof image>[]; pages: number }>((resolve) => (answers[search] = resolve))
    )
    render(<LibraryPicker find={find} onPick={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'From library' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Search by name' }), 'n')

    await act(async () => answers.n({ images: [image('new')], pages: 1 }))
    await act(async () => answers[''].call(null, { images: [image('old')], pages: 1 }))

    expect(screen.getByText('new.png')).toBeTruthy()
    expect(screen.queryByText('old.png')).toBeNull()
  })
})
