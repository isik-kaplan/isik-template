import { AttachmentDetailsForm } from '@/components/app-admin/AttachmentDetailsForm'
import { AttachmentLibraries } from '@/components/app-admin/AttachmentLibraries'
import { DeleteAttachmentButton } from '@/components/app-admin/DeleteAttachmentButton'
import { UploadAttachmentButton } from '@/components/app-admin/UploadAttachmentButton'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))
const failed = () => ({ data: undefined, error: {}, response: new Response(null, { status: 500 }) }) as never
const ok = (status = 200) => ({ data: {}, error: undefined, response: new Response(null, { status }) })
const api = {
  uploadAttachment: vi.fn(async () => ok(201)),
  changeAttachment: vi.fn(async () => ok()),
  deleteAttachment: vi.fn(async () => ok(204)),
  addAttachmentToLibrary: vi.fn(async () => ok()),
  removeAttachmentFromLibrary: vi.fn(async () => ok()),
}
vi.mock('@/lib/apiClients', () => ({ createApi: () => api }))

const LIBRARIES = [
  { key: 'legal', label: 'Legal documents' },
  { key: 'shared', label: 'Shared' },
] as never

describe('UploadAttachmentButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uploads the file picked into the libraries ticked, named and described as asked', async () => {
    render(<UploadAttachmentButton libraries={LIBRARIES} />)
    expect(screen.queryByRole('region')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    const form = screen.getByRole('region')
    expect(within(form).getByRole('heading', { name: 'Upload' })).toBeTruthy()
    expect(within(form).getByRole('group', { name: 'Put it in' })).toBeTruthy()
    const upload = within(form).getByRole('button', { name: 'Upload' })
    // Nothing picked yet, so nothing to send.
    expect(upload.hasAttribute('disabled')).toBe(true)

    const file = new File(['png'], 'scan.png', { type: 'image/png' })
    await userEvent.upload(screen.getByLabelText('File'), file)
    expect(screen.getByLabelText('Name').getAttribute('placeholder')).toBe('scan.png')
    await userEvent.type(screen.getByLabelText('Name'), ' Logo.png ')
    await userEvent.type(screen.getByLabelText('Alt text'), ' The logo ')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Shared' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Legal documents' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Legal documents' }))
    await userEvent.click(upload)

    expect(api.uploadAttachment).toHaveBeenCalledWith(
      file,
      { libraries: ['shared', 'legal'], name: 'Logo.png', alt: 'The logo' },
      expect.any(String)
    )
    expect(toast.success).toHaveBeenCalledWith('Uploaded.')
    expect(refresh).toHaveBeenCalled()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it("leaves the name and alt to the file's own where none is given, with no library ticked when none exist", async () => {
    render(<UploadAttachmentButton libraries={[]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    const file = new File(['png'], 'scan.png', { type: 'image/png' })
    await userEvent.upload(screen.getByLabelText('File'), file)
    await userEvent.upload(screen.getByLabelText('File'), [])
    expect(screen.getAllByRole('button', { name: 'Upload' }).at(-1)!.hasAttribute('disabled')).toBe(true)
    await userEvent.upload(screen.getByLabelText('File'), file)
    await userEvent.click(screen.getAllByRole('button', { name: 'Upload' }).at(-1)!)

    expect(api.uploadAttachment).toHaveBeenCalledWith(
      file,
      { libraries: [], name: undefined, alt: undefined },
      expect.any(String)
    )
  })

  it('sends the same file again under the same key, and another of its name under its own', async () => {
    api.uploadAttachment.mockResolvedValue(failed())
    render(<UploadAttachmentButton libraries={LIBRARIES} />)
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    const send = async (content?: string) => {
      const picked = content && new File([content], 'scan.png', { type: 'image/png', lastModified: 1 })
      if (picked) await userEvent.upload(screen.getByLabelText('File'), picked)
      await userEvent.click(screen.getAllByRole('button', { name: 'Upload' }).at(-1)!)
    }
    await send('one')
    await send()
    await send('another')

    const [first, again, another] = api.uploadAttachment.mock.calls.map((sent) => (sent as unknown[])[2])
    expect(again).toBe(first)
    expect(another).not.toBe(first)
    api.uploadAttachment.mockResolvedValue(ok() as never)
  })

  it('says so in its own words when the upload fails', async () => {
    api.uploadAttachment.mockResolvedValueOnce({
      data: undefined,
      error: {},
      response: new Response(null, { status: 500 }),
    } as never)
    render(<UploadAttachmentButton libraries={LIBRARIES} />)
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    await userEvent.upload(screen.getByLabelText('File'), new File(['png'], 'scan.png', { type: 'image/png' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Upload' }).at(-1)!)

    expect(toast.error).toHaveBeenCalledWith('Could not upload the file.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('AttachmentDetailsForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves a changed name and alt against the version read, and saves nothing unchanged or nameless', async () => {
    render(<AttachmentDetailsForm id="a1" etag='"a1-1"' name="logo.png" alt="" mayChange />)
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save.hasAttribute('disabled')).toBe(true)

    await userEvent.clear(screen.getByLabelText('Name'))
    expect(save.hasAttribute('disabled')).toBe(true)
    await userEvent.type(screen.getByLabelText('Name'), ' brand.png ')
    await userEvent.type(screen.getByLabelText('Alt text'), 'Our brand')
    await userEvent.click(save)

    expect(api.changeAttachment).toHaveBeenCalledWith(
      'a1',
      { name: 'brand.png', alt: 'Our brand' },
      expect.objectContaining({ 'If-Match': '"a1-1"' })
    )
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(refresh).toHaveBeenCalled()
  })

  it('saves a changed name alone, under its panel, and says so when saving fails', async () => {
    api.changeAttachment.mockResolvedValueOnce(failed())
    render(<AttachmentDetailsForm id="a1" etag={null} name="logo.png" alt="Logo" mayChange />)
    const panel = screen.getByRole('region', { name: 'Details' })

    await userEvent.type(within(panel).getByLabelText('Name'), 'x')
    await userEvent.click(within(panel).getByRole('button', { name: 'Save' }))

    expect(api.changeAttachment).toHaveBeenCalledWith('a1', { name: 'logo.pngx', alt: 'Logo' }, expect.anything())
    expect(toast.error).toHaveBeenCalledWith("Could not save the file's details.")
  })

  it('shows the details to read alone for somebody who may not change them', () => {
    render(<AttachmentDetailsForm id="a1" etag={null} name="logo.png" alt="Logo" mayChange={false} />)

    expect(screen.getByLabelText('Name').hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText('Alt text').hasAttribute('disabled')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('reads the page again when somebody else changed the file since', async () => {
    api.changeAttachment.mockResolvedValueOnce({
      data: undefined,
      error: { detail: 'x' },
      response: new Response(null, { status: 412 }),
    } as never)
    render(<AttachmentDetailsForm id="a1" etag='"a1-1"' name="logo.png" alt="" mayChange />)
    await userEvent.type(screen.getByLabelText('Alt text'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(refresh).toHaveBeenCalled()
  })
})

describe('AttachmentLibraries', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the libraries holding the file, adds it to another and takes it out of one', async () => {
    render(<AttachmentLibraries id="a1" holding={['legal', 'gone']} libraries={LIBRARIES} mayChange />)

    expect(screen.getByText('Legal documents')).toBeTruthy()
    expect(screen.getByText('gone')).toBeTruthy()
    expect((screen.getByLabelText('Library to add it to') as HTMLSelectElement).value).toBe('shared')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(api.addAttachmentToLibrary).toHaveBeenCalledWith('a1', 'shared', expect.any(String))

    await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])
    expect(api.removeAttachmentFromLibrary).toHaveBeenCalledWith('a1', 'legal', expect.any(String))
    expect(toast.success).toHaveBeenCalledWith('Done.')
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it.each(['Add', 'Remove'])('holds every button while one is out: %s', async (name) => {
    const never = () => new Promise<never>(() => undefined)
    api.addAttachmentToLibrary.mockImplementationOnce(never)
    api.removeAttachmentFromLibrary.mockImplementationOnce(never)
    render(<AttachmentLibraries id="a1" holding={['legal']} libraries={LIBRARIES} mayChange />)

    await userEvent.click(screen.getByRole('button', { name }))

    expect(screen.getAllByRole<HTMLButtonElement>('button').every(({ disabled }) => disabled)).toBe(true)
    api.addAttachmentToLibrary.mockReset().mockResolvedValue(ok() as never)
    api.removeAttachmentFromLibrary.mockReset().mockResolvedValue(ok() as never)
  })

  it('picks another library to add it to', async () => {
    render(<AttachmentLibraries id="a1" holding={[]} libraries={LIBRARIES} mayChange />)

    await userEvent.selectOptions(screen.getByLabelText('Library to add it to'), 'shared')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(api.addAttachmentToLibrary).toHaveBeenCalledWith('a1', 'shared', expect.any(String))
  })

  it("offers nothing to add when it's in every library, and nothing at all to somebody who may not change it", () => {
    const { unmount } = render(
      <AttachmentLibraries id="a1" holding={['legal', 'shared']} libraries={LIBRARIES} mayChange />
    )
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull()
    unmount()

    render(<AttachmentLibraries id="a1" holding={['legal']} libraries={LIBRARIES} mayChange={false} />)
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('offers nothing to add until a library is picked, when a new one turns up after the first read', async () => {
    const { rerender } = render(
      <AttachmentLibraries id="a1" holding={['legal', 'shared']} libraries={LIBRARIES} mayChange />
    )
    const more = [...(LIBRARIES as { key: string; label: string }[]), { key: 'extra', label: 'Extra' }] as never
    rerender(<AttachmentLibraries id="a1" holding={['legal', 'shared']} libraries={more} mayChange />)

    expect(screen.getByRole('button', { name: 'Add' }).hasAttribute('disabled')).toBe(true)
    await userEvent.selectOptions(screen.getByLabelText('Library to add it to'), 'extra')
    expect(screen.getByRole('button', { name: 'Add' }).hasAttribute('disabled')).toBe(false)
  })

  it('says so in its own words when the change fails, under its panel', async () => {
    api.addAttachmentToLibrary.mockResolvedValueOnce(failed())
    render(<AttachmentLibraries id="a1" holding={[]} libraries={LIBRARIES} mayChange />)

    await userEvent.click(
      within(screen.getByRole('region', { name: 'Libraries' })).getByRole('button', { name: 'Add' })
    )

    expect(toast.error).toHaveBeenCalledWith('Could not change its libraries.')
  })

  it("says why isik refused, in isik's words", async () => {
    api.removeAttachmentFromLibrary.mockResolvedValueOnce({
      data: undefined,
      error: { detail: 'Something shows it through this library alone.', code: 'in_use' },
      response: new Response(null, { status: 400 }),
    } as never)
    render(<AttachmentLibraries id="a1" holding={['legal']} libraries={LIBRARIES} mayChange />)

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(toast.error).toHaveBeenCalledWith('Something shows it through this library alone.')
  })
})

describe('DeleteAttachmentButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks first, then deletes against the version read and goes back to the list', async () => {
    render(<DeleteAttachmentButton id="a1" etag='"a1-1"' />)

    const asks = screen.getByRole('button', { name: 'Delete' })
    expect(asks.className).toContain('bg-destructive')
    await userEvent.click(asks)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Delete this file?' })).toBeTruthy()
    expect(screen.getByText("Nothing shows it now. Deleting it can't be undone.")).toBeTruthy()
    const confirm = within(dialog).getByRole('button', { name: 'Delete' })
    expect(confirm.className).toContain('bg-destructive')
    await userEvent.click(confirm)

    expect(api.deleteAttachment).toHaveBeenCalledWith('a1', expect.objectContaining({ 'If-Match': '"a1-1"' }))
    expect(toast.success).toHaveBeenCalledWith('Deleted.')
    expect(push).toHaveBeenCalledWith('/attachments')
    // Held until the page leaves, so a second click deletes nothing more.
    expect(confirm.hasAttribute('disabled')).toBe(true)
  })

  it('says so in its own words when the deletion fails', async () => {
    api.deleteAttachment.mockResolvedValueOnce(failed())
    render(<DeleteAttachmentButton id="a1" etag='"a1-1"' />)

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!)

    expect(toast.error).toHaveBeenCalledWith('Could not delete the file.')
  })

  it('reads the page again when something came to show it since', async () => {
    api.deleteAttachment.mockResolvedValueOnce({
      data: undefined,
      error: { detail: 'x' },
      response: new Response(null, { status: 412 }),
    } as never)
    render(<DeleteAttachmentButton id="a1" etag='"a1-1"' />)

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!)

    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})
