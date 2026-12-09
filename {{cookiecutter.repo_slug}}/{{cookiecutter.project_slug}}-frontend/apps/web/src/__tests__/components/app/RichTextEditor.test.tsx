import { RichTextEditor } from '@/components/app/RichTextEditor'

import { collectUncaught } from '@/__tests__/support/uncaught'
import { richTextExtensions } from '@/lib/richTextExtensions'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getSchema } from '@tiptap/core'
import { describe, expect, it, vi } from 'vitest'

const doc = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })

async function editable() {
  return waitFor(() => {
    const surface = screen.getByRole('textbox', { name: 'Body' })
    expect(surface.getAttribute('contenteditable')).toBe('true')
    return surface
  })
}

describe('RichTextEditor', () => {
  it('shows the document, named for a screen reader as a many-line box, with the prose styling and any extra class', async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" className="extra" />)

    const surface = await editable()
    expect(surface.getAttribute('aria-multiline')).toBe('true')
    expect(surface.textContent).toBe('Hello')
    expect(surface.className).toContain('prose')
    expect(surface.className).toContain('extra')
  })

  it('hands back the document as JSON when it changes', async () => {
    const onChange = vi.fn()
    render(<RichTextEditor content={doc('Hello')} label="Body" onChange={onChange} />)
    const surface = await editable()

    surface.querySelector('p')!.textContent = 'Hello world'

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(onChange.mock.lastCall![0]).toEqual(doc('Hello world'))
  })

  it('is read-only, without the image button, when not editable', async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" editable={false} uploadImage={vi.fn()} />)

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Body' }).getAttribute('contenteditable')).toBe('false')
    )
    expect(screen.queryByText('Add image')).toBeNull()
  })

  it('offers no image button without somewhere to upload to', async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" />)

    await editable()
    expect(screen.queryByText('Add image')).toBeNull()
  })

  it('uploads a picked image and puts it in, showing the attachment it is', async () => {
    const uploadImage = vi.fn(async () => ({ id: 'a1', url: 'https://api.example.test/v0/attachments/a1/' }))
    const onChange = vi.fn()
    render(<RichTextEditor content={doc('Hello')} label="Body" onChange={onChange} uploadImage={uploadImage} />)
    await editable()

    const file = new File(['png'], 'logo.png', { type: 'image/png' })
    await userEvent.upload(screen.getByLabelText('Add image'), file)

    expect(uploadImage).toHaveBeenCalledWith(file)
    await waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain('"attachment":"a1"'))
    expect(screen.getByRole('img', { name: 'logo.png' }).getAttribute('src')).toBe(
      'https://api.example.test/v0/attachments/a1/'
    )
    expect((screen.getByLabelText('Add image') as HTMLInputElement).value).toBe('')
  })

  it('holds what has a Markdown form alone, and images by the attachment they show', () => {
    const schema = getSchema(richTextExtensions)

    expect(Object.keys(schema.marks).sort()).toEqual(['bold', 'code', 'italic', 'link'])
    expect(Object.keys(schema.nodes.image.spec.attrs ?? {})).toEqual(
      expect.arrayContaining(['src', 'alt', 'attachment'])
    )
    expect(schema.nodes.image.spec.attrs?.attachment).toEqual({ default: null })
  })

  it('does not throw when the document changes and no onChange was given', async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" />)
    const surface = await editable()

    const uncaught = collectUncaught()
    surface.querySelector('p')!.textContent = 'Hello world'
    surface.dispatchEvent(new InputEvent('input', { bubbles: true }))

    expect(await uncaught.stop()).toEqual([])
  })

  it("draws the image button as one of the toolbar's, titled for a pointer", async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" uploadImage={vi.fn()} />)

    const button = (await waitFor(() => screen.getByLabelText('Add image'))).closest('label')!
    expect(button.className).toContain('size-8')
    expect(button.getAttribute('title')).toBe('Add image')
  })

  it('puts nothing in when the upload fails, or when nothing was picked', async () => {
    const onChange = vi.fn()
    const uploadImage = vi.fn(async () => null)
    render(<RichTextEditor content={doc('Hello')} label="Body" onChange={onChange} uploadImage={uploadImage} />)
    await editable()

    await userEvent.upload(screen.getByLabelText('Add image'), new File(['png'], 'logo.png', { type: 'image/png' }))
    fireEvent.change(screen.getByLabelText('Add image'), { target: { files: [] } })

    expect(uploadImage).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('img')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('puts in an image picked from the library, by the attachment it is, with its alt or else its name', async () => {
    const onChange = vi.fn()
    const find = vi.fn(async () => ({
      images: [
        { id: 'a1', name: 'logo.png', alt: 'Our logo', url: 'https://api.example.test/v0/attachments/a1/file/' },
        { id: 'a2', name: 'seal.png', alt: '', url: 'https://api.example.test/v0/attachments/a2/file/' },
      ],
      pages: 1,
    }))
    render(<RichTextEditor content={doc('Hello')} label="Body" onChange={onChange} pickImage={find} />)
    await editable()
    // Picking alone, with no upload: the rule still sets it apart from the other tools.
    expect(screen.queryByLabelText('Add image')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'From library' }))
    await userEvent.click(await screen.findByRole('button', { name: 'logo.png' }))
    await waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain('"attachment":"a1"'))
    expect(screen.getByRole('img', { name: 'Our logo' })).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'From library' }))
    await userEvent.click(await screen.findByRole('button', { name: 'seal.png' }))
    await waitFor(() => expect(screen.getByRole('img', { name: 'seal.png' })).toBeTruthy())
  })

  describe('the toolbar', () => {
    const TOOLS = [
      'Bold',
      'Italic',
      'Heading 1',
      'Heading 2',
      'Heading 3',
      'Bulleted list',
      'Numbered list',
      'Quote',
      'Link',
      'Code',
      'Code block',
    ]

    const pressedTools = () =>
      Array.from(screen.getByRole('toolbar').querySelectorAll('button[aria-pressed="true"]')).map((button) =>
        button.getAttribute('aria-label')
      )

    // The paragraph selected through the DOM, as a pointer would, so a tool has text to work on.
    async function selected(text = 'Hello') {
      const onChange = vi.fn()
      render(<RichTextEditor content={doc(text)} label="Body" onChange={onChange} />)
      const surface = await editable()
      await userEvent.click(surface)
      const range = document.createRange()
      range.selectNodeContents(surface.querySelector('p')!)
      document.getSelection()!.removeAllRanges()
      document.getSelection()!.addRange(range)
      fireEvent(document, new Event('selectionchange'))
      return onChange
    }

    it('names every tool, sticks to the top of a long page, and says none is on in plain text', async () => {
      render(<RichTextEditor content={doc('Hello')} label="Body" />)
      await editable()

      const toolbar = screen.getByRole('toolbar', { name: 'Formatting' })
      expect(toolbar.className).toContain('sticky top-0')
      const buttons = Array.from(toolbar.querySelectorAll('button'))
      expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(TOOLS)
      expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(TOOLS.map(() => 'false'))
      // Off, a tool is a plain ghost button.
      expect(buttons[0].className).toContain('hover:bg-muted')
      // A rule between each group: marks, headings, blocks, then links and code.
      expect(toolbar.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(3)
    })

    it.each([
      ['an upload', { uploadImage: vi.fn() }],
      ['a library', { pickImage: vi.fn(async () => ({ images: [], pages: 1 })) }],
      ['both', { uploadImage: vi.fn(), pickImage: vi.fn(async () => ({ images: [], pages: 1 })) }],
    ])('sets the image tools apart by one more rule, given %s', async (_, images) => {
      render(<RichTextEditor content={doc('Hello')} label="Body" {...images} />)
      await editable()

      const toolbar = screen.getByRole('toolbar', { name: 'Formatting' })
      expect(toolbar.querySelectorAll(':scope > span[aria-hidden="true"]')).toHaveLength(1)
    })

    it('has no rule after the last group without image tools', async () => {
      render(<RichTextEditor content={doc('Hello')} label="Body" />)
      await editable()

      expect(screen.getByRole('toolbar', { name: 'Formatting' }).querySelectorAll(':scope > span')).toHaveLength(0)
    })

    it.each([
      ['Bold', 'bold'],
      ['Italic', 'italic'],
      ['Code', 'code'],
    ])('%s marks the selection, and shows itself pressed', async (name, mark) => {
      const onChange = await selected()

      await userEvent.click(screen.getByRole('button', { name }))

      await waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain(`"type":"${mark}"`))
      await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true'))
      expect(screen.getByRole('button', { name }).className).toContain('bg-secondary')
      // That tool alone: the others stay off.
      expect(pressedTools()).toEqual([name])
    })

    it.each([
      ['Heading 1', '"type":"heading","attrs":{"level":1}'],
      ['Heading 2', '"type":"heading","attrs":{"level":2}'],
      ['Heading 3', '"type":"heading","attrs":{"level":3}'],
      ['Bulleted list', '"type":"bulletList"'],
      ['Numbered list', '"type":"orderedList"'],
      ['Quote', '"type":"blockquote"'],
      ['Code block', '"type":"codeBlock"'],
    ])('%s turns the paragraph into one, and shows itself pressed', async (name, made) => {
      const onChange = await selected()

      await userEvent.click(screen.getByRole('button', { name }))

      await waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain(made))
      await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true'))
      expect(pressedTools()).toEqual([name])
    })

    it('links the selection to the address asked for, takes it off for none, and does nothing when asked to stop', async () => {
      const onChange = await selected()
      const prompt = vi.spyOn(window, 'prompt')

      prompt.mockReturnValueOnce(null)
      await userEvent.click(screen.getByRole('button', { name: 'Link' }))
      expect(prompt).toHaveBeenLastCalledWith('Link to (empty to remove the link)', '')
      expect(JSON.stringify(onChange.mock.lastCall?.[0] ?? {})).not.toContain('"type":"link"')

      prompt.mockReturnValueOnce('https://example.test/')
      await userEvent.click(screen.getByRole('button', { name: 'Link' }))
      await waitFor(() =>
        expect(JSON.stringify(onChange.mock.lastCall?.[0])).toContain('"href":"https://example.test/"')
      )

      // Asked again, it offers the link already there.
      prompt.mockReturnValueOnce('')
      await userEvent.click(screen.getByRole('button', { name: 'Link' }))
      expect(prompt).toHaveBeenLastCalledWith('Link to (empty to remove the link)', 'https://example.test/')
      await waitFor(() => expect(JSON.stringify(onChange.mock.lastCall?.[0])).not.toContain('"type":"link"'))
      prompt.mockRestore()
    })

    it('has no toolbar while read only, and puts what it is given along its foot', async () => {
      render(
        <RichTextEditor
          content={doc('Hello')}
          label="Body"
          editable={false}
          actions={<button type="button">Save</button>}
        />
      )

      await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Body' }).getAttribute('contenteditable')).toBe('false')
      )
      expect(screen.queryByRole('toolbar')).toBeNull()
      expect(screen.getByRole('button', { name: 'Save' }).parentElement?.className).toContain('border-t')
    })

    it('has no foot without anything to put there', async () => {
      const { container } = render(<RichTextEditor content={doc('Hello')} label="Body" />)
      await editable()

      expect(container.querySelector('.border-t')).toBeNull()
    })
  })
})
