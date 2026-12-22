import { RichTextEditor } from '@/components/app/RichTextEditor'
import {
  type RichTextVariable,
  VariablePicker,
  VariableSuggestions,
  variableShown,
  variableToken,
  variablesMatching,
} from '@/components/app/VariableChip'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Editor } from '@tiptap/core'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// Two braces spelled apart: the project template would read a literal pair as its own.
const OPEN = '{' + '{'

const LABELS: Record<string, string> = {
  company: 'Company name',
  email: 'Contact email',
  version: 'Version',
  date: 'In force from',
}

const variable = fc
  .record({
    name: fc.constantFrom(...Object.keys(LABELS)),
    snapshot: fc.boolean(),
    value: fc.option(fc.oneof(fc.constantFrom('Acme', ''), fc.nat(9)), { nil: null }),
    source: fc.option(fc.constantFrom('version.label', 'version.effective_at'), { nil: null }),
    frozen_at: fc.option(fc.constant('2026-01-01T00:00:00Z'), { nil: null }),
  })
  .map((each) => ({ ...each, label: LABELS[each.name] })) as fc.Arbitrary<RichTextVariable>

const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] }
const variables = fc.uniqueArray(variable, { selector: (each) => each.name, maxLength: 4 })
const query = fc.constantFrom('', 'o', 'VER', 'company', 'zz')

describe('the variable picker', () => {
  test.prop([variables.filter((all) => all.length > 0), query])(
    'lists each variable matching the search with its kind, name, what it shows and when it froze, and picks it',
    async (all, searched) => {
      freshDom()
      const onPick = vi.fn()
      render(<VariablePicker variables={all} open onOpenChange={vi.fn()} onPick={onPick} />)
      fireEvent.change(screen.getByRole('searchbox', { name: 'Search variables' }), { target: { value: searched } })
      const matching = variablesMatching(all, searched)
      const rows = within(screen.getByRole('dialog')).queryAllByRole('listitem')
      expect(rows).toHaveLength(matching.length)
      expect(screen.queryByText('No variable matches.') !== null).toBe(matching.length === 0)
      matching.forEach((each, at) => {
        const row = rows[at]
        expect(row.textContent).toContain(each.label)
        expect(row.textContent).toContain(variableToken(each.name))
        expect(row.textContent).toContain(variableShown(each.name, each))
        // The kind's own badge says "Frozen on publish"; when it froze is a line of its own.
        expect(/Frozen (?!on publish)/.test(row.textContent ?? '')).toBe(each.frozen_at !== null)
      })
      if (matching.length > 0) {
        fireEvent.click(within(rows[0]).getByRole('button'))
        expect(onPick).toHaveBeenCalledWith(matching[0].name)
      }
      cleanup()
    }
  )
})

describe('a variable in the editor', () => {
  test.prop([variables])(
    'shows each named variable as a chip of what it shows, and lists them on two opening braces',
    async (all) => {
      freshDom()
      let editor: Editor | undefined
      // Each declared one, and one nothing declares any more.
      const named = [...all.map((each) => each.name), 'gone']
      const content = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: named.map((name) => ({ type: 'variable', attrs: { name } })),
          },
        ],
      }
      render(
        <RichTextEditor
          content={content}
          label="Body"
          variables={all}
          onReady={(ready) => {
            editor = ready
          }}
        />
      )
      await waitFor(() => expect(editor).toBeDefined())
      for (const name of named)
        await waitFor(() =>
          expect(document.querySelector(`[data-variable="${name}"]`)?.textContent).toBe(
            variableShown(
              name,
              all.find((each) => each.name === name)
            )
          )
        )
      // Selected, a chip is ringed, so it reads as the one thing a delete takes.
      act(() => {
        editor!.commands.setNodeSelection(1)
      })
      await waitFor(() =>
        expect(document.querySelector(`[data-variable="${named[0]}"]`)?.className).toContain('ring-1')
      )
      act(() => {
        editor!.chain().focus('end').insertContent(OPEN).run()
      })
      if (all.length > 0) {
        // The braces become a list at the cursor; the one picked goes in their place.
        fireEvent.mouseDown(await screen.findByRole('option', { name: new RegExp(all[0].label) }))
        await waitFor(() => expect(editor!.getJSON().content![0].content!.length).toBe(named.length + 1))
        // The shelf above the text puts one in too.
        fireEvent.click(
          within(screen.getByRole('group', { name: 'Variables' })).getByRole('button', { name: all[0].label })
        )
        await waitFor(() => expect(editor!.getJSON().content![0].content!.length).toBe(named.length + 2))
      } else {
        // Nothing to name: no list, and the braces stay as text.
        expect(screen.queryByRole('listbox')).toBeNull()
        expect(screen.queryByRole('group', { name: 'Variables' })).toBeNull()
        expect(editor!.getText()).toContain(OPEN)
      }
      cleanup()
    }
  )
})

describe('the list two braces open', () => {
  test.prop([
    variables.filter((all) => all.length > 0),
    // A key the list leaves to the editor now and then among the arrows.
    fc.array(fc.constantFrom('ArrowDown', 'ArrowUp', 'Shift'), { maxLength: 6 }),
    fc.constantFrom('Enter', 'Tab'),
  ])(
    'moves round with the arrows, puts in the one marked on Enter or Tab, and says when nothing matches',
    async (all, moves, pick) => {
      freshDom()
      let editor: Editor | undefined
      render(<RichTextEditor content={EMPTY} label="Body" variables={all} onReady={(ready) => (editor = ready)} />)
      await waitFor(() => expect(editor).toBeDefined())
      const press = (key: string) => fireEvent.keyDown(editor!.view.dom, { key })
      act(() => {
        editor!.chain().focus('end').insertContent(OPEN).run()
      })
      await screen.findByRole('listbox')
      // Where the arrows leave the mark, counted round the list as the list counts it.
      let at = 0
      for (const move of moves) {
        act(() => {
          press(move)
        })
        if (move !== 'Shift') at = (at + (move === 'ArrowDown' ? 1 : all.length - 1)) % all.length
      }
      expect(screen.getAllByRole('option')[at].getAttribute('aria-selected')).toBe('true')
      act(() => {
        press(pick)
      })
      await waitFor(() =>
        expect(
          editor!.getJSON().content![0].content!.map((node) => (node as { attrs?: { name?: string } }).attrs?.name)
        ).toEqual([all[at].name])
      )

      act(() => {
        editor!
          .chain()
          .focus('end')
          .insertContent(OPEN + 'zz')
          .run()
      })
      expect(await screen.findByText('No variable matches.')).toBeTruthy()
      // Nothing to put in: the keys are the editor's again.
      expect(press('ArrowDown')).toBe(true)
      cleanup()
    }
  )
})

describe('the list at the braces', () => {
  test.prop([variables, fc.option(fc.record({ left: fc.nat(500), bottom: fc.nat(500) }), { nil: null })])(
    'sits under the braces, or at the top left while the editor cannot say where they are',
    (all, rect) => {
      freshDom()
      const asking = { query: '', clientRect: () => rect, command: vi.fn() }
      render(<VariableSuggestions asking={asking as never} variables={all} />)
      expect(screen.getByRole('listbox').style.cssText).toBe(
        `left: ${rect?.left ?? 0}px; top: ${(rect?.bottom ?? 0) + 4}px;`
      )
      cleanup()
    }
  )
})
