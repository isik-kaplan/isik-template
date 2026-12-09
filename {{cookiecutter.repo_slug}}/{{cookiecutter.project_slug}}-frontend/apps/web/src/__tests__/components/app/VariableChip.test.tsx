import { RichTextEditor } from '@/components/app/RichTextEditor'
import { type RichTextVariable, VariablePicker, variableShown, variableToken } from '@/components/app/VariableChip'

import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Editor } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'

const OPEN = '{' + '{'
const TITLE = 'Insert a variable'
const HINT = 'It shows its value wherever the text is read. Typing two opening braces opens this too.'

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

describe('VariablePicker', () => {
  it('lists each variable with what it shows, and puts the one picked in', async () => {
    const onPick = vi.fn()
    const onOpenChange = vi.fn()
    render(<VariablePicker variables={[company, version]} open onOpenChange={onOpenChange} onPick={onPick} />)

    expect(screen.getByRole('button', { name: /Company name/ }).textContent).toContain('Acme')
    await userEvent.click(screen.getByRole('button', { name: /Version/ }))

    expect(onPick).toHaveBeenCalledWith('version')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('opens from its toolbar button', async () => {
    const onOpenChange = vi.fn()
    render(<VariablePicker variables={[company]} open={false} onOpenChange={onOpenChange} onPick={vi.fn()} />)

    const button = screen.getByRole('button', { name: 'Insert a variable' })
    expect([button.getAttribute('aria-label'), button.getAttribute('title')]).toEqual([
      'Insert a variable',
      'Insert a variable',
    ])
    await userEvent.click(button)

    expect(onOpenChange).toHaveBeenCalledWith(true)
  })

  it('titles its dialog, with a hint under the title', () => {
    render(<VariablePicker variables={[company]} open onOpenChange={vi.fn()} onPick={vi.fn()} />)

    const dialog = screen.getByRole('dialog', { name: TITLE })
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)!.textContent).toBe(HINT)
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

  it('asks which variable on two opening braces, and puts the one picked in', async () => {
    const editor = await editing([company, version])

    act(() => {
      editor.commands.focus('end')
      editor.view.someProp('handleTextInput', (handle) =>
        handle(editor.view, editor.state.selection.from, editor.state.selection.from, OPEN, () =>
          editor.state.tr.insertText(OPEN)
        )
      )
    })
    await userEvent.click(await screen.findByRole('button', { name: /Version/ }))

    await waitFor(() =>
      expect(JSON.stringify(editor.getJSON())).toContain('"type":"variable","attrs":{"name":"version"')
    )
    // The braces typed went; only the variables' own nodes remain.
    const texts = editor.getJSON().content![0].content!.filter((node) => node.type === 'text')
    expect(texts.map((node) => (node as { text?: string }).text)).toEqual(['By '])
  })

  it('asks nothing on mount, nor for what is typed after two braces already written', async () => {
    let editor: Editor | undefined
    const text = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `a ${OPEN}` }] }] }
    render(
      <RichTextEditor
        content={text}
        label="Body"
        variables={[company]}
        onReady={(ready) => {
          editor = ready
        }}
      />
    )
    await waitFor(() => expect(editor).toBeDefined())
    expect(editor!.extensionManager.extensions.map((each) => each.name)).toContain('variableTrigger')
    expect(screen.queryByRole('dialog')).toBeNull()

    act(() => {
      editor!.commands.focus('end')
      editor!.view.someProp('handleTextInput', (handle) =>
        handle(editor!.view, editor!.state.selection.from, editor!.state.selection.from, 'c', () =>
          editor!.state.tr.insertText('c')
        )
      )
    })

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers no variables to an editor given an empty list of them', async () => {
    await editing([])

    expect(screen.queryByRole('button', { name: 'Insert a variable' })).toBeNull()
  })

  it('leaves two braces as text where there is nothing to name', async () => {
    const editor = await editing()

    act(() => {
      editor.commands.focus('end')
      editor.view.someProp('handleTextInput', (handle) =>
        handle(editor.view, editor.state.selection.from, editor.state.selection.from, OPEN, () =>
          editor.state.tr.insertText(OPEN)
        )
      )
    })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Insert a variable' })).toBeNull()
  })
})
