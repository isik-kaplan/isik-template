{% if cookiecutter.legal_documents != "excluded" -%}
import { VariablesPanel } from '@/components/app-admin/VariablesPanel'
{% endif -%}
import { RichTextEditor } from '@/components/app/RichTextEditor'
import { type RichTextVariable, variableShown{% if cookiecutter.legal_documents != "excluded" %}, variableToken{% endif %} } from '@/components/app/VariableChip'

import { freshDom } from '../../support/dom'
import { test } from '@fast-check/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor{% if cookiecutter.legal_documents != "excluded" %}, within{% endif %} } from '@testing-library/react'
import type { Editor } from '@tiptap/core'
import fc from 'fast-check'
import { describe, expect{% if cookiecutter.legal_documents != "excluded" %}, vi{% endif %} } from 'vitest'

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

const variables = fc.uniqueArray(variable, { selector: (each) => each.name, maxLength: 4 })
{%- if cookiecutter.legal_documents != "excluded" %}

describe('the variables panel', () => {
  test.prop([variables.filter((all) => all.length > 0), fc.boolean()])(
    'lists each variable with its kind, name, what it shows and when it froze, and inserts it when it may',
    async (all, inserting) => {
      freshDom()
      const onInsert = vi.fn()
      render(<VariablesPanel variables={all} onInsert={inserting ? onInsert : undefined} />)
      const rows = within(screen.getByRole('region', { name: 'Variables' })).getAllByRole('listitem')
      expect(rows).toHaveLength(all.length)
      all.forEach((each, at) => {
        const row = rows[at]
        expect(row.textContent).toContain(each.label)
        expect(row.textContent).toContain(variableToken(each.name))
        expect(row.textContent).toContain(variableShown(each.name, each))
        // The kind's own badge says "Frozen on publish"; when it froze is a line of its own.
        expect(/Frozen (?!on publish)/.test(row.textContent ?? '')).toBe(each.frozen_at !== null)
      })
      const inserts = screen.queryAllByRole('button', { name: 'Insert' })
      expect(inserts).toHaveLength(inserting ? all.length : 0)
      if (inserting) {
        fireEvent.click(inserts[0])
        expect(onInsert).toHaveBeenCalledWith(all[0].name)
      }
      cleanup()
    }
  )
})
{%- endif %}

describe('a variable in the editor', () => {
  test.prop([variables])(
    'shows each named variable as a chip of what it shows, and asks which one on two opening braces',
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
        editor!.commands.focus('end')
        editor!.view.someProp('handleTextInput', (handle) =>
          handle(editor!.view, editor!.state.selection.from, editor!.state.selection.from, OPEN, () =>
            editor!.state.tr.insertText(OPEN)
          )
        )
      })
      if (all.length > 0) {
        // The braces become a question; the one picked goes in.
        fireEvent.click(await screen.findByRole('button', { name: new RegExp(all[0].label) }))
        await waitFor(() => expect(editor!.getJSON().content![0].content!.length).toBe(named.length + 1))
        // The toolbar asks the same question.
        fireEvent.click(screen.getByRole('button', { name: 'Insert a variable' }))
        fireEvent.click(await screen.findByRole('button', { name: new RegExp(all[0].label) }))
        await waitFor(() => expect(editor!.getJSON().content![0].content!.length).toBe(named.length + 2))
      } else {
        // Nothing to name: no question, and the document keeps only what it had.
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(editor!.getJSON().content![0].content!.length).toBe(named.length)
      }
      cleanup()
    }
  )
})
