import type { RichTextReferences } from '@/components/app/ReferenceChip'
import { RichTextEditor } from '@/components/app/RichTextEditor'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import type { ReferenceFilter, ReferenceOption, ResolvedReference } from '@isikk/core/richtext/references'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Editor } from '@tiptap/core'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const PAGE = 'https://app.test/docs/legal/'
const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] }
const NAMES = ['Privacy Policy', 'Terms of Service', 'Cookies']

const shows = fc.constantFrom(['latest'], ['latest', 'published', 'version'])
const options = fc
  .uniqueArray(fc.record({ at: fc.nat(2), hint: fc.option(fc.constant('In force'), { nil: undefined }) }), {
    selector: (each) => each.at,
  })
  .map((all) => all.map(({ at, hint }): ReferenceOption => ({ id: `d${at}`, text: NAMES[at], ...(hint && { hint }) })))

type Drawn = {
  ways: string[]
  found: ReferenceOption[]
  more: boolean
  failing: boolean
  filters?: ReferenceFilter[]
  asked?: (filters: Record<string, Record<string, string[]>>) => void
}

/** A backend holding `found`, with a second page where there is `more`, its first answer failing on `failing`. */
function backend({ ways, found, more, failing, filters = [], asked = () => {} }: Drawn): RichTextReferences['find'] {
  const labelled = ways.map((key) => ({ key, label: `As ${key}` }))
  const group = { kind: 'document', label: 'Document', shows: labelled }
  let fails = failing
  return {
    kinds: async () => [{ ...group, mentions: [{ opens: '@', closes: null }], filters }],
    search: async ({ cursor, filters: values }) => {
      asked(values)
      if (fails) {
        fails = false
        throw new Error('offline')
      }
      if (cursor) return { groups: [{ ...group, results: [{ id: 'later', text: 'Later' }], next: null }] }
      return { groups: [{ ...group, results: found, next: more ? 'c1' : null }] }
    },
    target: async (_kind, id) => ({
      shows: labelled.map((show) => ({ ...show, text: `${id}, ${show.key}`, href: PAGE + id })),
    }),
  }
}

describe('a reference in a text', () => {
  test.prop(
    [fc.option(fc.record({ text: fc.constantFrom(...NAMES), linked: fc.boolean() }), { nil: null }), fc.boolean()],
    {
      examples: [
        [{ text: NAMES[0], linked: true }, false],
        [{ text: NAMES[0], linked: true }, true],
        [null, false],
      ],
    }
  )('reads as what it names now, else as last known, and links only where the text is read', async (now, editable) => {
    freshDom()
    const attrs = { kind: 'document', id: 'd0', show: 'latest' }
    const resolved: ResolvedReference[] = now
      ? [{ ...attrs, text: now.text, href: now.linked ? PAGE : null, hidden: false }]
      : []
    const references = {
      find: backend({ ways: ['latest'], found: [], more: false, failing: false }),
      resolved,
      onNamed: vi.fn(),
    }
    const node = { type: 'reference', attrs: { ...attrs, text: 'Last known' } }
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [node] }] }
    let editor: Editor | undefined
    render(
      <RichTextEditor
        content={content}
        label="Body"
        editable={editable}
        references={references}
        onReady={(ready) => (editor = ready)}
      />
    )

    const shown = await screen.findByText(now?.text ?? 'Last known')
    if (editable) {
      // Selected, a chip is ringed, so it reads as the one thing a delete takes.
      act(() => {
        editor!.commands.setNodeSelection(1)
      })
      await waitFor(() => expect(document.querySelector('[data-reference]')?.className).toContain('ring-1'))
    }
    expect(shown.closest('a')?.getAttribute('href') ?? null).toBe(now?.linked && !editable ? PAGE : null)
    cleanup()
  })
})

describe('the list a mention opens', () => {
  const drawn = fc.record({ ways: shows, found: options, more: fc.boolean(), failing: fc.boolean() })
  const both = [
    { id: 'd0', text: NAMES[0] },
    { id: 'd1', text: NAMES[1], hint: 'In force' },
  ]
  const all = ['latest', 'published', 'version']
  test.prop([drawn, fc.boolean()], {
    examples: [
      [{ ways: all, found: both, more: true, failing: true }, true],
      [{ ways: all, found: both, more: false, failing: false }, false],
      [{ ways: ['latest'], found: [], more: false, failing: false }, false],
    ],
  })(
    'retries, pages, and puts in the one pressed the way pressed, or closes on a press elsewhere',
    async (given, last) => {
      freshDom()
      let editor!: Editor
      const onNamed = vi.fn()
      const references = { find: backend(given), resolved: [], onNamed }
      render(
        <RichTextEditor content={EMPTY} label="Body" references={references} onReady={(ready) => (editor = ready)} />
      )
      await waitFor(() => expect(editor).toBeDefined())
      await act(async () => {})
      act(() => editor.view.dispatch(editor.state.tr.insertText('@')))
      const list = await screen.findByRole('listbox')
      if (given.failing) fireEvent.mouseDown(await within(list).findByRole('button', { name: 'Try again' }))
      if (given.more) {
        fireEvent.mouseDown(await within(list).findByRole('button', { name: 'Show more' }))
        await within(list).findByText('Later')
      }
      const count = given.found.length + (given.more ? 1 : 0)
      if (count === 0) {
        await within(list).findByText('Nothing matches.')
        fireEvent.mouseDown(document.body)
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(editor.getText()).toBe('@')
      } else {
        const rows = await within(list).findAllByRole('option')
        expect(rows).toHaveLength(count)
        const row = rows[last ? count - 1 : 0]
        fireEvent.mouseMove(row)
        expect(editor.view.dom.getAttribute('aria-activedescendant')).toBe(row.id)
        const way = given.ways.at(-1)!
        if (given.ways.length > 1) {
          fireEvent.mouseDown(within(row).getByRole('button'))
          fireEvent.mouseDown(await within(list).findByRole('option', { name: new RegExp(`As ${way}`) }))
        } else fireEvent.mouseDown(row)
        await waitFor(() => expect(onNamed).toHaveBeenCalledWith(expect.objectContaining({ show: way })))
        expect(screen.queryByRole('listbox')).toBeNull()
      }
      cleanup()
    }
  )
})

describe('the filters of a mention', () => {
  const terms = fc.uniqueArray(
    fc
      .record({
        name: fc.constantFrom('status', 'gift', 'city', 'owner'),
        type: fc.constantFrom('choice' as const, 'boolean' as const, 'text' as const),
        multiple: fc.boolean(),
        listed: fc.option(fc.uniqueArray(fc.constantFrom('open', 'paid', 'sent'), { maxLength: 3 }), { nil: null }),
      })
      .map(({ name, type, multiple, listed }): ReferenceFilter => {
        const choices = type === 'choice' && listed ? listed.map((value) => ({ value, label: `Is ${value}` })) : null
        return { name, label: name, type, multiple: multiple && type === 'choice', choices }
      }),
    { selector: ({ name }) => name, maxLength: 4 }
  )
  const steps = fc.array(fc.nat(9), { maxLength: 6 })
  const each: ReferenceFilter[] = [
    { name: 'status', label: 'status', type: 'choice', multiple: true, choices: [{ value: 'open', label: 'Is open' }] },
    { name: 'gift', label: 'gift', type: 'boolean', multiple: false, choices: null },
    { name: 'city', label: 'city', type: 'text', multiple: false, choices: null },
    { name: 'owner', label: 'owner', type: 'choice', multiple: false, choices: null },
  ]

  test.prop([terms, steps, fc.constantFrom('Enter', 'Escape')], {
    examples: [
      [each, [0, 1, 2, 3, 3], 'Enter'],
      [each.slice(3), [], 'Escape'],
    ],
  })('search by what is on, say how much that is, and leave out one nobody can set', async (filters, given, back) => {
    freshDom()
    let editor!: Editor
    const asked = vi.fn()
    const found = [{ id: 'd0', text: NAMES[0] }]
    const find = backend({ ways: ['latest'], found, more: false, failing: false, filters, asked })
    const references = { find, resolved: [], onNamed: vi.fn() }
    render(
      <RichTextEditor content={EMPTY} label="Body" references={references} onReady={(ready) => (editor = ready)} />
    )
    await waitFor(() => expect(editor).toBeDefined())
    await act(async () => {})
    act(() => editor.view.dispatch(editor.state.tr.insertText('@')))
    const list = await screen.findByRole('listbox')
    await within(list).findByText(NAMES[0])

    const settable = filters.filter(({ type, choices }) => type !== 'choice' || choices?.length)
    fireEvent.keyDown(editor.view.dom, { key: 'ArrowDown', altKey: true })
    const shown = within(list)
      .queryAllByRole('group')
      .map((group) => group.getAttribute('aria-label'))
    expect(shown).toEqual([...settable.map(({ label }) => `Document: ${label}`), 'Document'])

    const values: Record<string, string[]> = {}
    for (const at of settable.length > 0 ? given : []) {
      const { name, type, multiple, choices } = settable[at % settable.length]
      const group = within(within(list).getByRole('group', { name: `Document: ${name}` }))
      const before = values[name] ?? []
      if (type === 'text') {
        fireEvent.mouseDown(group.getByRole('option'))
        const field = group.getByRole('textbox')
        expect(document.activeElement).toBe(field)
        fireEvent.change(field, { target: { value: before.length > 0 ? '' : 'Ber' } })
        fireEvent.keyDown(field, { key: 'x' })
        fireEvent.keyDown(field, { key: back })
        expect(document.activeElement).toBe(editor.view.dom)
        values[name] = before.length > 0 ? [] : ['Ber']
      } else {
        const all = choices?.map(({ value }) => value) ?? ['true', 'false']
        const value = all[at % all.length]
        fireEvent.mouseDown(group.getAllByRole('option')[at % all.length])
        const others = multiple ? before.filter((other) => other !== value) : []
        values[name] = before.includes(value) ? others : [...others, value]
      }
      const on = Object.entries(values).filter(([, chosen]) => chosen.length > 0)
      await waitFor(() =>
        expect(asked).toHaveBeenLastCalledWith(on.length > 0 ? { document: Object.fromEntries(on) } : {})
      )
      const number = on.flatMap(([, chosen]) => chosen).length
      expect(within(list).getByRole('button', { name: number > 0 ? `Filters (${number} on)` : 'Filters' })).toBeTruthy()
    }
    cleanup()
  })
})
