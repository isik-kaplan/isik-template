import { ReferenceSuggestions, type RichTextReferences } from '@/components/app/ReferenceChip'
import { RichTextEditor } from '@/components/app/RichTextEditor'

import {
  type ReferenceFilter,
  type ReferenceKind,
  type ReferenceOption,
  type ReferenceSearchRequest,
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

const STATUS: ReferenceFilter = {
  name: 'status',
  label: 'Status',
  type: 'choice',
  multiple: true,
  choices: [
    { value: 'open', label: 'Open' },
    { value: 'paid', label: 'Paid' },
  ],
}
const GIFT: ReferenceFilter = { name: 'gift', label: 'Gift', type: 'boolean', multiple: false, choices: null }
const CITY: ReferenceFilter = { name: 'city', label: 'City', type: 'text', multiple: false, choices: null }
// A row to pick, which comes without choices: nobody types its id.
const OWNER: ReferenceFilter = { name: 'owner', label: 'Owner', type: 'choice', multiple: false, choices: null }

type Over = {
  shows?: typeof SHOWS
  next?: string | null
  results?: ReferenceOption[]
  filters?: ReferenceFilter[]
  typed?: ReferenceKind['typed']
}

function searching(over: Over = {}) {
  const shows = over.shows ?? SHOWS
  const group = { kind: 'document', label: 'Document', shows, results: over.results ?? [PRIVACY, TERMS] }
  return {
    kinds: vi.fn(async () => [{ ...DOCUMENT, shows, filters: over.filters ?? [], typed: over.typed }]),
    search: vi.fn(async (_request: ReferenceSearchRequest) => ({ groups: [{ ...group, next: over.next ?? null }] })),
    target: vi.fn(async (_kind: string, id: string) => ({
      shows: shows.map((show) => ({ ...show, text: `${id} ${show.key}`, href: PAGE })),
    })),
    typed: vi.fn(async (texts: string[], _signal: AbortSignal) => ({
      matches: texts
        .filter((text) => text === 'ORD-10')
        .map((text) => ({ text, kind: 'document', id: 'd1', show: 'latest', shown: { text: 'Order 10', href: PAGE } })),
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

describe('the filters of a mention', () => {
  const key = (editor: Editor, name: string, altKey = false) =>
    fireEvent.keyDown(editor.view.dom, { key: name, altKey })
  const lastFilters = (find: ReturnType<typeof searching>) => find.search.mock.calls.at(-1)![0].filters
  const chosen = (list: HTMLElement) =>
    within(list)
      .queryAllByRole('option', { checked: true })
      .map((option) => option.textContent)

  it('are offered only where a kind has one the writer can set', async () => {
    const { editor, list } = await asked(searching({ filters: [OWNER, { ...STATUS, choices: [] }] }))
    await within(list).findAllByRole('option')

    expect(within(list).queryByRole('button', { name: /Filters/ })).toBeNull()
    key(editor, 'ArrowDown', true)
    expect(within(list).queryByRole('group', { name: 'Document: Owner' })).toBeNull()
  })

  it('open and turn on by key, the text keeping the focus, and say how many are on', async () => {
    const find = searching({ filters: [STATUS, OWNER, GIFT] })
    const { editor, list, named } = await asked(find)
    await within(list).findAllByRole('option')
    const button = within(list).getByRole('button', { name: 'Filters' })
    expect([button.getAttribute('aria-expanded'), button.getAttribute('tabindex')]).toEqual(['false', '-1'])

    key(editor, 'ArrowDown', true)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const status = within(list).getByRole('group', { name: 'Document: Status' })
    const [open, paid] = within(status).getAllByRole('option')
    expect([open, paid].map((each) => each.getAttribute('aria-selected'))).toEqual(['true', 'false'])
    expect([open, paid].map((each) => each.className.includes('bg-muted'))).toEqual([true, false])
    expect(editor.view.dom.getAttribute('aria-activedescendant')).toBe(open.id)
    expect(chosen(list)).toEqual([])

    key(editor, 'Enter')
    key(editor, 'ArrowDown')
    key(editor, 'Enter')
    key(editor, 'ArrowRight')
    key(editor, 'Enter')
    expect(chosen(list)).toEqual(['Open', 'Paid', 'Yes'])
    expect(open.querySelector('svg')).toBeTruthy()
    expect(lastFilters(find)).toEqual({ document: { status: ['open', 'paid'], gift: ['true'] } })
    expect(within(list).getByRole('button', { name: 'Filters (3 on)' })).toBeTruthy()
    expect(within(list).queryByRole('group', { name: 'Document: Owner' })).toBeNull()

    key(editor, 'Escape')
    expect(within(list).queryByRole('group', { name: 'Document: Status' })).toBeNull()
    expect(within(list).getByRole('button', { name: 'Filters (3 on)' })).toBeTruthy()
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(2))
    key(editor, 'Enter')
    await waitFor(() => expect(named()).toContainEqual(expect.objectContaining({ id: 'd1' })))
  })

  it('open, turn on and off, and close with the pointer', async () => {
    const find = searching({ filters: [GIFT] })
    const { list } = await asked(find)
    await within(list).findAllByRole('option')
    const press = (name: string) => fireEvent.mouseDown(within(list).getByRole('button', { name }))

    press('Filters')
    const no = within(list).getByRole('option', { name: 'No' })
    expect(no.querySelector('svg')).toBeNull()
    expect(fireEvent.mouseDown(no)).toBe(false)
    expect(chosen(list)).toEqual(['No'])
    expect(lastFilters(find)).toEqual({ document: { gift: ['false'] } })
    fireEvent.mouseDown(within(list).getByRole('option', { name: 'No' }))
    expect(chosen(list)).toEqual([])
    expect(lastFilters(find)).toEqual({})

    press('Filters')
    expect(within(list).queryByRole('option', { name: 'No' })).toBeNull()
  })

  it('take typing in a field of their own, and Enter or Escape there goes back to the text', async () => {
    const find = searching({ filters: [CITY] })
    const { editor, list } = await asked(find)
    await within(list).findAllByRole('option')
    key(editor, 'ArrowDown', true)
    const field = within(list).getByRole<HTMLInputElement>('textbox', { name: 'Document: City' })
    const option = within(list).getByRole('option', { name: 'Value' })
    expect(option.getAttribute('aria-selected')).toBe('true')
    expect(option.closest('li')!.className).toMatch(/items-center.*bg-muted/)
    // Empty until typed in, and out of the tab order, as the keys stay in the text.
    expect([field.value, field.getAttribute('tabindex')]).toEqual(['', '-1'])

    key(editor, 'Enter')
    expect(document.activeElement).toBe(field)
    fireEvent.change(field, { target: { value: 'Ber' } })
    expect(field.value).toBe('Ber')
    expect(lastFilters(find)).toEqual({ document: { city: ['Ber'] } })
    // Enter that ends a composition is the input method's.
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(field, { key: 'a' })
    expect(document.activeElement).toBe(field)

    for (const back of ['Enter', 'Escape']) {
      fireEvent.mouseDown(option)
      expect(document.activeElement).toBe(field)
      expect(fireEvent.keyDown(field, { key: back })).toBe(false)
      expect(document.activeElement).toBe(editor.view.dom)
      expect(within(list).getByRole('textbox', { name: 'Document: City' })).toBeTruthy()
    }
    fireEvent.change(field, { target: { value: '' } })
    expect(lastFilters(find)).toEqual({})
  })

  it('stay apart where two kinds have ones of the same names', async () => {
    const said = vi.spyOn(console, 'error')
    const find = searching({ filters: [CITY, STATUS] })
    const [first] = await find.kinds()
    find.kinds.mockResolvedValue([first, { ...first, kind: 'person', label: 'Person' }])
    const { editor, list } = await asked(find)
    await within(list).findAllByRole('option')
    key(editor, 'ArrowDown', true)

    const inside = (name: string) => within(within(list).getByRole('group', { name }))
    for (const kind of ['Document', 'Person']) {
      expect(inside(`${kind}: City`).getAllByRole('option')).toHaveLength(1)
      expect(
        inside(`${kind}: Status`)
          .getAllByRole('option')
          .map((option) => option.textContent)
      ).toEqual(['Open', 'Paid'])
    }
    const city = inside('Person: City').getByRole('option')
    expect(city.getAttribute('aria-selected')).toBe('false')
    fireEvent.mouseDown(city)
    expect(document.activeElement).toBe(inside('Person: City').getByRole('textbox'))
    fireEvent.mouseDown(inside('Person: Status').getByRole('option', { name: 'Paid' }))
    expect(chosen(list)).toEqual(['Paid'])
    expect(lastFilters(find)).toEqual({ person: { status: ['paid'] } })
    expect(said).not.toHaveBeenCalled()
    said.mockRestore()
  })

  it('keep what the keys are on in view', async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { editor, list } = await asked()
    const [, second] = await within(list).findAllByRole('option')

    key(editor, 'ArrowDown')

    expect(scrolled.mock.contexts.at(-1)).toBe(second)
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'nearest' })
    scrolled.mockRestore()
  })
})

describe('a text typed whole', () => {
  it('becomes what it names once something follows it, and stays text where it names nothing', async () => {
    let editor!: Editor
    const find = searching({ typed: [{ pattern: 'ORD-[0-9]+' }] })
    const onNamed = vi.fn()
    const references = { find, resolved: [], onNamed }
    render(
      <RichTextEditor content={EMPTY} label="Text" references={references} onReady={(ready) => (editor = ready)} />
    )
    await waitFor(() => expect(find.kinds).toHaveBeenCalled())
    await act(async () => {})
    const type = (text: string) =>
      act(async () => [...text].forEach((each) => editor.view.dispatch(editor.state.tr.insertText(each))))

    await type('ORD-11 and ORD-10')
    expect(find.typed.mock.calls.map(([texts]) => texts)).toEqual([['ORD-11']])
    await type(' ')

    await waitFor(() => expect(onNamed).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', href: PAGE })))
    const line = editor.getJSON().content![0].content!
    expect(line[0]).toEqual({ type: 'text', text: 'ORD-11 and ' })
    expect(line[1]).toMatchObject({ type: 'reference', attrs: { kind: 'document', id: 'd1', show: 'latest' } })
  })
})
