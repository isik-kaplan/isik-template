import { ReferenceSuggestions, type RichTextReferences } from '@/components/app/ReferenceChip'
import { RichTextEditor } from '@/components/app/RichTextEditor'

import {
  type ReferenceKind,
  type ReferenceOption,
  type ResolvedReference,
  createReferenceSearch,
} from '@isikk/core/richtext/references'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Editor } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'

const SHOWS = [
  { key: 'latest', label: 'Link to the latest version' },
  { key: 'version', label: 'Version number' },
]
const DOCUMENT: ReferenceKind = {
  kind: 'document',
  label: 'Document',
  mentions: [{ opens: '@', closes: null }],
  shows: SHOWS,
  filters: [],
}
const PRIVACY: ReferenceOption = { id: 'd1', text: 'Privacy Policy' }
const TERMS: ReferenceOption = { id: 'd2', text: 'Terms of Service', hint: 'In force' }
const PAGE = 'https://app.test/docs/legal/privacy-policy'

const resolved: ResolvedReference = {
  kind: 'document',
  id: 'd1',
  show: 'latest',
  text: 'Privacy Policy',
  href: PAGE,
  hidden: false,
}

const naming = (text: string) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'reference', attrs: { kind: 'document', id: 'd1', show: 'latest', text } }],
    },
  ],
})
const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] }

function searching(over: { shows?: typeof SHOWS; next?: string | null; results?: ReferenceOption[] } = {}) {
  const shows = over.shows ?? SHOWS
  const group = { kind: 'document', label: 'Document', shows, results: over.results ?? [PRIVACY, TERMS] }
  return {
    kinds: vi.fn(async () => [{ ...DOCUMENT, shows }]),
    search: vi.fn(async () => ({ groups: [{ ...group, next: over.next ?? null }] })),
    target: vi.fn(async (_kind: string, id: string) => ({
      shows: shows.map((show) => ({ ...show, text: `${id} ${show.key}`, href: PAGE })),
    })),
  }
}

/** An editor whose writer has just typed an @, with what it searches. */
async function asked(find: RichTextReferences['find'] = searching()) {
  let editor!: Editor
  const onNamed = vi.fn()
  const references: RichTextReferences = { find, resolved: [], onNamed }
  render(<RichTextEditor content={EMPTY} label="Text" references={references} onReady={(ready) => (editor = ready)} />)
  await waitFor(() => expect(find.kinds).toHaveBeenCalled())
  await act(async () => {})
  act(() => editor.view.dispatch(editor.state.tr.insertText('@')))
  const list = await screen.findByRole('listbox', { name: 'Link to something here' })
  const named = () => editor.getJSON().content?.[0].content?.map((node) => 'attrs' in node && node.attrs)
  return { editor, list, named, onNamed }
}

describe('a reference in a text', () => {
  it('reads as what it names now, and links there only where the text is read', async () => {
    const references = { find: searching(), resolved: [resolved], onNamed: vi.fn() }
    const { rerender } = render(
      <RichTextEditor key="read" content={naming('Old name')} label="Text" editable={false} references={references} />
    )
    const link = await screen.findByRole('link', { name: 'Privacy Policy' })
    expect(link.getAttribute('href')).toBe(PAGE)
    expect(references.find.kinds).not.toHaveBeenCalled()

    rerender(<RichTextEditor key="write" content={naming('Old name')} label="Text" references={references} />)
    expect(await screen.findByText('Privacy Policy')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Privacy Policy' })).toBeNull()
  })

  it('reads as its last known text where nothing says more', async () => {
    render(<RichTextEditor content={naming('Old name')} label="Text" editable={false} />)

    expect(await screen.findByText('Old name')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('is marked while it is the one selected', async () => {
    let editor!: Editor
    render(<RichTextEditor content={naming('Old name')} label="Text" onReady={(ready) => (editor = ready)} />)
    const chip = (await screen.findByText('Old name')).closest('[data-reference="document"]')!
    expect(chip.className).not.toContain('ring-ring')
    expect(chip.className).toContain('bg-muted')

    act(() => void editor.commands.setNodeSelection(1))

    await waitFor(() => expect(chip.className).toContain('ring-ring'))
  })
})

describe('typing a mention', () => {
  it('lists what matches at the cursor and puts in the one pressed', async () => {
    const { list, named, onNamed } = await asked()
    const options = await within(list).findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Privacy Policy', 'Terms of ServiceIn force'])
    expect(within(list).getByRole('group', { name: 'Document' })).toBeTruthy()
    expect(within(list).queryByText('Nothing matches.')).toBeNull()
    expect(options.every((option) => option.className.includes('cursor-pointer'))).toBe(true)

    fireEvent.mouseDown(options[1])

    expect(named()).toContainEqual({ kind: 'document', id: 'd2', show: 'latest', text: 'Terms of Service' })
    await waitFor(() => expect(onNamed).toHaveBeenCalledWith(expect.objectContaining({ id: 'd2', href: PAGE })))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('marks the option under the pointer, and tells the text which it is', async () => {
    const { editor, list } = await asked()
    const [first, second] = await within(list).findAllByRole('option')
    expect(first.getAttribute('aria-selected')).toBe('true')

    fireEvent.mouseMove(second)
    expect([first, second].map((each) => each.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect([first, second].map((each) => each.className.includes('bg-muted'))).toEqual([false, true])
    expect(editor.view.dom.getAttribute('aria-activedescendant')).toBe(second.id)

    fireEvent.mouseMove(second)
    fireEvent.mouseDown(document.body)
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(editor.view.dom.hasAttribute('aria-activedescendant')).toBe(false)
    expect(editor.getText()).toBe('@')
  })

  it('opens the ways to show one, and puts it in the way pressed', async () => {
    const { list, named } = await asked()
    const opener = await within(list).findByRole('button', { name: 'Ways to show Terms of Service' })
    // Out of the tab order: the keys stay in the text.
    expect(opener.getAttribute('tabindex')).toBe('-1')
    fireEvent.mouseDown(opener)

    const ways = await within(list).findByRole('group', { name: 'Ways to show it' })
    const [latest, version] = within(ways).getAllByRole('option')
    expect([latest, version].map((each) => each.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    expect([latest, version].map((each) => each.className.includes('bg-muted'))).toEqual([true, false])
    expect(within(list).getByText('Terms of Service').closest('li')!.contains(ways)).toBe(true)
    expect(await within(version).findByText('d2 version')).toBeTruthy()
    // The pointer crossing the option again leaves its ways open.
    fireEvent.mouseMove(within(list).getByText('Terms of Service'))
    expect(within(list).getByRole('group', { name: 'Ways to show it' })).toBeTruthy()

    fireEvent.mouseDown(version)

    expect(named()).toContainEqual(expect.objectContaining({ id: 'd2', show: 'version' }))
  })

  it('offers no ways where there is one', async () => {
    const { list } = await asked(searching({ shows: SHOWS.slice(0, 1) }))
    await within(list).findAllByRole('option')

    expect(within(list).queryByRole('button')).toBeNull()
  })

  it('says so when nothing matches', async () => {
    const { editor, list } = await asked(searching({ results: [] }))

    expect(await within(list).findByText('Nothing matches.')).toBeTruthy()
    expect(editor.view.dom.hasAttribute('aria-activedescendant')).toBe(false)
    expect(within(list).queryByRole('button')).toBeNull()
  })

  it('tries a failed search again', async () => {
    const find = searching()
    find.search.mockRejectedValueOnce(new Error('offline'))
    const { list } = await asked(find)
    expect(await within(list).findByText('The search failed.')).toBeTruthy()
    expect(within(list).queryByText('Nothing matches.')).toBeNull()

    fireEvent.mouseDown(within(list).getByRole('button', { name: 'Try again' }))

    expect(await within(list).findAllByRole('option')).toHaveLength(2)
    expect(within(list).queryByText('The search failed.')).toBeNull()
  })

  it('shows more where there is more', async () => {
    const find = searching({ next: 'after-d2' })
    const { list } = await asked(find)
    const more = await within(list).findByRole('button', { name: 'Show more' })
    find.search.mockResolvedValueOnce({
      groups: [
        { kind: 'document', label: 'Document', shows: SHOWS, results: [{ id: 'd3', text: 'Cookies' }], next: null },
      ],
    })

    fireEvent.mouseDown(more)

    expect(await within(list).findByText('Cookies')).toBeTruthy()
    expect(find.search).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'after-d2' }))
    expect(within(list).queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('offers a retry in place of the next page that failed', async () => {
    const find = searching({ next: 'after-d2' })
    const { list } = await asked(find)
    const more = await within(list).findByRole('button', { name: 'Show more' })
    find.search.mockRejectedValueOnce(new Error('offline'))

    fireEvent.mouseDown(more)

    expect(await within(list).findByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(within(list).queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('stands below the cursor, and closes on a press anywhere else for as long as it is there', async () => {
    const find = searching()
    const search = createReferenceSearch(find)
    await search.load()
    search.open(['document'], '')
    const editor = { view: { dom: document.createElement('div') } } as unknown as Editor
    const asking = () => ({
      query: '',
      clientRect: () => ({ left: 12, right: 12, top: 10, bottom: 30 }),
      insert: vi.fn(),
      dismiss: vi.fn(),
    })
    const [before, now] = [asking(), asking()]
    const { rerender, unmount } = render(<ReferenceSuggestions asking={before} search={search} editor={editor} />)
    await within(screen.getByRole('listbox')).findAllByRole('option')
    expect(screen.getByRole('listbox').style).toMatchObject({ left: '12px', top: '34px' })

    rerender(<ReferenceSuggestions asking={now} search={search} editor={editor} />)
    fireEvent.mouseDown(screen.getByText('Document'))
    expect(now.dismiss).not.toHaveBeenCalled()
    fireEvent.mouseDown(document.body)
    unmount()
    fireEvent.mouseDown(document.body)

    expect([before.dismiss.mock.calls.length, now.dismiss.mock.calls.length]).toEqual([0, 1])
  })

  it('leaves an @ alone in a text that names nothing', async () => {
    const user = userEvent.setup()
    render(<RichTextEditor content={EMPTY} label="Text" />)

    await user.type(await screen.findByRole('textbox', { name: 'Text' }), '@')

    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
