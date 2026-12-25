import type { RichTextReferences } from '@/components/app/ReferenceChip'
import { RichTextEditor } from '@/components/app/RichTextEditor'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import type { ReferenceOption, ResolvedReference } from '@isikk/core/richtext/references'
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

type Drawn = { ways: string[]; found: ReferenceOption[]; more: boolean; failing: boolean }

/** A backend holding `found`, with a second page where there is `more`, its first answer failing on `failing`. */
function backend({ ways, found, more, failing }: Drawn): RichTextReferences['find'] {
  const labelled = ways.map((key) => ({ key, label: `As ${key}` }))
  const group = { kind: 'document', label: 'Document', shows: labelled }
  let fails = failing
  return {
    kinds: async () => [{ ...group, mentions: [{ opens: '@', closes: null }], filters: [] }],
    search: async ({ cursor }) => {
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
