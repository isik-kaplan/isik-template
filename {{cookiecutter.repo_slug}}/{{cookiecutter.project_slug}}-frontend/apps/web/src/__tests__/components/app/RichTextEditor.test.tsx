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

  it('draws the image button as a small outlined one', async () => {
    render(<RichTextEditor content={doc('Hello')} label="Body" uploadImage={vi.fn()} />)

    const button = (await waitFor(() => screen.getByLabelText('Add image'))).closest('label')!
    expect(button.className).toContain('bg-background')
    expect(button.className).toContain('h-8')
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
})
