import { RichTextEditor } from '@/components/app/RichTextEditor'
import {
  type Asking,
  type RichTextVariable,
  VariablePicker,
  VariableShelf,
  VariableSuggestions,
  variableShown,
  variableToken,
  variablesMatching,
} from '@/components/app/VariableChip'

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Editor } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'

const OPEN = '{' + '{'
const TITLE = 'Insert a variable'
const HINT = 'It shows its value wherever the text is read. Typing two opening braces lists them at the cursor too.'

const company: RichTextVariable = {
  name: 'company',
  label: 'Company name',
  snapshot: true,
  value: 'Acme',
  source: null,
  frozen_at: null,
}
const version: RichTextVariable = {
  name: 'version',
  label: 'Version',
  snapshot: true,
  value: null,
  source: 'version.label',
  frozen_at: null,
}

const naming = (name: string) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'By ' },
        { type: 'variable', attrs: { name } },
      ],
    },
  ],
})

describe('variableShown', () => {
  it('reads as its value, else its source, else its name in braces', () => {
    expect(variableShown('company', company)).toBe('Acme')
    expect(variableShown('version', version)).toBe('version.label')
    expect(variableShown('gone', undefined)).toBe(OPEN + 'gone}}')
    expect(variableShown('zero', { ...company, value: 0 })).toBe('0')
    expect(variableToken('company')).toBe(OPEN + 'company}}')
  })
})

describe('variablesMatching', () => {
  it('keeps those whose label or name holds what was typed, any case, in declared order', () => {
    expect(variablesMatching([company, version], '')).toEqual([company, version])
    expect(variablesMatching([company, version], 'VER')).toEqual([version])
    expect(variablesMatching([company, version], 'company n')).toEqual([company])
    expect(variablesMatching([company, version], 'nope')).toEqual([])
    const named = { ...version, name: 'x_ref', label: 'Other' }
    expect(variablesMatching([company, named], 'X_R')).toEqual([named])
  })
})

describe('VariablePicker', () => {
  it('lists each variable with its kind, name, what it shows and when it froze, and puts the one picked in', async () => {
    const onPick = vi.fn()
    const onOpenChange = vi.fn()
    const live = { ...version, snapshot: false }
    const frozen = { ...company, frozen_at: '2026-01-01T00:00:00Z' }
    render(<VariablePicker variables={[frozen, live]} open onOpenChange={onOpenChange} onPick={onPick} />)

    const first = screen.getByRole('button', { name: /Company name/ })
    expect(first.textContent).toContain('Acme')
    expect(first.textContent).toContain(variableToken('company'))
    expect(first.textContent).toContain('Frozen on publish')
    expect(first.textContent).toContain('Frozen Jan 1, 2026, 12:00 AM')
    const second = screen.getByRole('button', { name: /Version/ })
    expect(second.textContent).toContain('Live')
    expect(second.textContent).not.toMatch(/Frozen/)
    // Only the frozen one says when.
    expect(screen.getAllByText(/^Frozen \w{3} \d/)).toHaveLength(1)
    await userEvent.click(second)

    expect(onPick).toHaveBeenCalledWith('version')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('narrows the list to what is searched for, and says when nothing matches', async () => {
    render(<VariablePicker variables={[company, version]} open onOpenChange={vi.fn()} onPick={vi.fn()} />)

    expect(screen.getByRole('searchbox', { name: 'Search variables' }).getAttribute('placeholder')).toBe(
      'Search variables'
    )
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search variables' }), 'vers')
    expect(screen.queryByRole('button', { name: /Company name/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Version/ })).toBeTruthy()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search variables' }), 'nope')
    expect(screen.getByText('No variable matches.')).toBeTruthy()
  })

  it('titles its dialog, with a hint under the title', () => {
    render(<VariablePicker variables={[company]} open onOpenChange={vi.fn()} onPick={vi.fn()} />)

    const dialog = screen.getByRole('dialog', { name: TITLE })
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)!.textContent).toBe(HINT)
  })
})

describe('VariableSuggestions', () => {
  it('sits at the braces, or at the top left while the editor cannot say where they are', () => {
    const asking = (rect: DOMRect | null) =>
      ({ query: '', clientRect: () => rect, command: vi.fn() }) as unknown as Asking
    const { rerender } = render(
      <VariableSuggestions asking={asking(new DOMRect(30, 40, 0, 10))} variables={[company]} />
    )
    expect(screen.getByRole('listbox').style.cssText).toBe('left: 30px; top: 54px;')

    rerender(<VariableSuggestions asking={asking(null)} variables={[company]} />)
    expect(screen.getByRole('listbox').style.cssText).toBe('left: 0px; top: 4px;')

    // Nor where the editor gives no way to ask.
    const placeless = { query: '', command: vi.fn() } as unknown as Asking
    rerender(<VariableSuggestions asking={placeless} variables={[company]} />)
    expect(screen.getByRole('listbox').style.cssText).toBe('left: 0px; top: 4px;')
  })
})

describe('VariableShelf', () => {
  const many = Array.from({ length: 10 }, (_, at) => ({ ...company, name: `v${at}`, label: `Label ${at}` }))

  it('offers the first eight as chips titled by what they show, and puts the one clicked in', async () => {
    const onPick = vi.fn()
    render(<VariableShelf variables={many} onPick={onPick} />)

    const shelf = screen.getByRole('group', { name: 'Variables' })
    const chips = Array.from(shelf.querySelectorAll('button')).filter((each) => each.textContent!.startsWith('Label'))
    expect(chips.map((each) => each.textContent)).toEqual(many.slice(0, 8).map((each) => each.label))
    expect(chips[0].getAttribute('title')).toBe('Acme')
    await userEvent.click(chips[3])

    expect(onPick).toHaveBeenCalledWith('v3')
  })

  it('opens every variable, the ones past the chips too, from its last button', async () => {
    const onPick = vi.fn()
    render(<VariableShelf variables={many} onPick={onPick} />)
    expect(screen.queryByRole('dialog')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'All variables' }))
    await userEvent.click(await screen.findByRole('button', { name: /Label 9/ }))

    expect(onPick).toHaveBeenCalledWith('v9')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('a variable in the editor', () => {
  async function editing(variables?: RichTextVariable[]) {
    let editor: Editor | undefined
    render(
      <RichTextEditor
        content={naming('company')}
        label="Body"
        variables={variables}
        onReady={(ready) => {
          editor = ready
        }}
      />
    )
    await waitFor(() => expect(editor).toBeDefined())
    return editor!
  }

  it('shows as a chip with its value, its name before the value arrives', async () => {
    const { container, rerender } = render(<RichTextEditor content={naming('company')} label="Body" />)
    await waitFor(() =>
      expect(container.querySelector('[data-variable="company"]')?.textContent).toBe(OPEN + 'company}}')
    )

    rerender(<RichTextEditor content={naming('company')} label="Body" variables={[version, company]} />)
    await waitFor(() => expect(container.querySelector('[data-variable="company"]')?.textContent).toBe('Acme'))
    // Titled by its label once known, by its name before.
    expect(container.querySelector('[data-variable="company"]')!.getAttribute('title')).toBe('Company name')
  })

  it('is titled by its name while no variable of that name is declared', async () => {
    const { container } = render(<RichTextEditor content={naming('company')} label="Body" variables={[version]} />)

    await waitFor(() =>
      expect(container.querySelector('[data-variable="company"]')?.textContent).toBe(OPEN + 'company}}')
    )
    expect(container.querySelector('[data-variable="company"]')!.getAttribute('title')).toBe('company')
  })

  it('rings the chip while it is selected, so it can be deleted as one', async () => {
    const editor = await editing([company])
    const chip = () => document.querySelector('[data-variable="company"]')!

    expect(chip().className).toContain('bg-muted')
    expect(chip().className).not.toContain('ring-1')
    act(() => {
      editor.commands.setNodeSelection(4)
    })

    await waitFor(() => expect(chip().className).toContain('ring-1'))
  })

  function typing(editor: Editor, text: string) {
    act(() => {
      editor.chain().focus('end').insertContent(text).run()
    })
  }

  // Whether the key was left to the editor, as fireEvent says: false where something stopped it.
  function pressing(editor: Editor, key: string) {
    let left = true
    act(() => {
      left = fireEvent.keyDown(editor.view.dom, { key })
    })
    return left
  }

  const options = () => screen.getAllByRole('option').map((each) => each.textContent)
  const named = (editor: Editor) =>
    editor
      .getJSON()
      .content![0].content!.filter((node) => node.type === 'variable')
      .map((node) => (node as { attrs: { name: string } }).attrs.name)

  it('lists the variables at the cursor on two opening braces, and puts the one clicked in their place', async () => {
    const editor = await editing([company, version])

    typing(editor, OPEN)
    expect(await screen.findByRole('listbox', { name: TITLE })).toBeTruthy()
    expect(options()).toEqual(['Company nameAcme', 'Versionversion.label'])
    await userEvent.click(screen.getByRole('option', { name: /Version/ }))

    await waitFor(() => expect(named(editor)).toEqual(['company', 'version']))
    // The braces typed went; only the variables' own nodes remain.
    const texts = editor.getJSON().content![0].content!.filter((node) => node.type === 'text')
    expect(texts.map((node) => (node as { text?: string }).text)).toEqual(['By '])
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('narrows the list as more is typed, and says when nothing matches', async () => {
    const editor = await editing([company, version])

    typing(editor, OPEN + 'ver')
    await waitFor(() => expect(options()).toEqual(['Versionversion.label']))
    typing(editor, 'xx')

    expect(await screen.findByText('No variable matches.')).toBeTruthy()
    // Nothing to put in: the keys are the editor's own again, and Enter breaks the line.
    expect(pressing(editor, 'ArrowDown')).toBe(true)
    pressing(editor, 'Enter')
    await waitFor(() => expect(editor.getJSON().content).toHaveLength(2))
  })

  it('moves through the list with the arrows, round at either end, and puts in the one on Enter or Tab', async () => {
    // Three, so a step up is not a step down.
    const editor = await editing([company, version, { ...company, name: 'city', label: 'City' }])

    typing(editor, OPEN)
    await screen.findByRole('listbox')
    const active = () =>
      screen.getAllByRole('option').findIndex((each) => each.getAttribute('aria-selected') === 'true')
    const marked = () =>
      screen.getAllByRole('option').findIndex((each) => each.className.split(' ').includes('bg-muted'))
    expect([active(), marked()]).toEqual([0, 0])
    pressing(editor, 'ArrowDown')
    expect(active()).toBe(1)
    pressing(editor, 'ArrowUp')
    expect(active()).toBe(0)
    pressing(editor, 'ArrowUp')
    expect([active(), marked()]).toEqual([2, 2])
    pressing(editor, 'ArrowDown')
    expect(active()).toBe(0)
    pressing(editor, 'ArrowDown')
    expect(active()).toBe(1)
    // Other keys are the editor's.
    pressing(editor, 'Shift')
    expect(active()).toBe(1)
    pressing(editor, 'Enter')
    await waitFor(() => expect(named(editor)).toEqual(['company', 'version']))

    typing(editor, OPEN)
    await screen.findByRole('listbox')
    pressing(editor, 'Tab')
    await waitFor(() => expect(named(editor)).toEqual(['company', 'version', 'company']))
  })

  it('closes the list on Escape, leaving the braces typed', async () => {
    const editor = await editing([company])

    typing(editor, OPEN)
    await screen.findByRole('listbox')
    pressing(editor, 'Escape')

    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(editor.getText()).toContain(OPEN)
  })

  it('puts in a chip clicked on the shelf above the text, at the cursor', async () => {
    const editor = await editing([company, version])
    act(() => {
      editor.commands.focus('end')
    })

    await userEvent.click(
      within(screen.getByRole('group', { name: 'Variables' })).getByRole('button', { name: 'Version' })
    )

    await waitFor(() => expect(named(editor)).toEqual(['company', 'version']))
  })

  it('lists nothing on mount', async () => {
    const editor = await editing([company])

    expect(editor.extensionManager.extensions.map((each) => each.name)).toContain('variableSuggestion')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('offers no variables to an editor given an empty list of them, nor to one only read', async () => {
    await editing([])
    expect(screen.queryByRole('group', { name: 'Variables' })).toBeNull()
    cleanup()

    render(<RichTextEditor content={naming('company')} label="Body" variables={[company]} editable={false} />)
    await waitFor(() => expect(document.querySelector('[data-variable="company"]')?.textContent).toBe('Acme'))
    expect(screen.queryByRole('group', { name: 'Variables' })).toBeNull()
  })

  it('leaves two braces as text where there is nothing to name', async () => {
    const editor = await editing()

    typing(editor, OPEN)

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(editor.getText()).toContain(OPEN)
  })
})
