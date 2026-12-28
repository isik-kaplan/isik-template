import { ProfilePhoto } from '@/components/app-auth/ProfilePhoto'

import { MAXIMUM_BYTES } from '@/lib/useProfilePhoto'

import { ResolvingImage } from '../../support/resolvingImage'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.example.test' }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const USER = { email: 'jane@example.test', first_name: 'Jane', last_name: 'Doe', username: 'jane', etag: '"v1"' }
const PATH = '/v0/users/u1/photo/?v=p1'
const PHOTO = `http://api.example.test${PATH}`
const PICTURE = new File(['png'], 'me.png', { type: 'image/png' })

function answering(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const sent = vi.fn<typeof fetch>(async () => Response.json(body, { status, headers }))
  globalThis.fetch = sent
  return sent
}

/** As a proxy in front of the API may answer: nothing to read a reason from. */
function bodiless(status: number) {
  globalThis.fetch = vi.fn(async () => new Response(null, { status, headers: { 'Content-Length': '0' } }))
}

const onSaved = vi.fn()
const shown = (photo?: string) => render(<ProfilePhoto user={USER} etag={USER.etag} photo={photo} onSaved={onSaved} />)
const picker = () => screen.getByLabelText('Choose a picture') as HTMLInputElement
const pick = (file: File = PICTURE) => fireEvent.change(picker(), { target: { files: [file] } })
const button = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null

describe('ProfilePhoto', () => {
  const originalFetch = globalThis.fetch
  // An error thrown by a handler reaches no assertion: the browser only reports it.
  const broke = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('Image', ResolvingImage)
    window.addEventListener('error', broke)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    globalThis.fetch = originalFetch
    window.removeEventListener('error', broke)
    expect(broke).not.toHaveBeenCalled()
  })

  it('offers somebody without one to add it, saying what is taken, with nothing to remove', () => {
    shown()

    expect(screen.getByText('JD')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
    expect(button('Add a photo')).toBeTruthy()
    expect(button('Remove photo')).toBeNull()
    expect(screen.getByText("A JPEG, PNG or WebP picture of 10 MB at most. It's cropped to a square.")).toBeTruthy()
    expect(picker().accept).toBe('image/jpeg,image/png,image/webp')
    expect([picker().type, picker().hidden]).toEqual(['file', true])
  })

  it('shows the photo there, said to be of them, with the ways to change it', async () => {
    shown(PHOTO)

    expect((await screen.findByRole('img', { name: 'Photo of Jane Doe' })).getAttribute('src')).toBe(PHOTO)
    expect(button('Change photo')).toBeTruthy()
    expect(button('Remove photo')).toBeTruthy()
    expect(button('Add a photo')).toBeNull()
  })

  it('opens the picker from the keyboard', async () => {
    shown()
    const opened = vi.spyOn(picker(), 'click')

    await userEvent.tab()
    expect(document.activeElement).toBe(button('Add a photo'))
    await userEvent.keyboard('{Enter}')

    expect(opened).toHaveBeenCalledOnce()
  })

  it('sends a picked picture against the version read, shows what came back and hands on its version', async () => {
    const saved = { ...USER, photo: PATH }
    const sent = answering(200, saved, { ETag: '"v2"' })
    shown()

    pick()

    expect((await screen.findByRole('img', { name: 'Photo of Jane Doe' })).getAttribute('src')).toBe(PHOTO)
    const request = sent.mock.calls[0][0] as Request
    expect([request.method, request.url]).toEqual(['PUT', 'http://api.example.test/v0/users/me/photo/'])
    expect(request.headers.get('If-Match')).toBe('"v1"')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(onSaved).toHaveBeenCalledWith({ ...saved, etag: '"v2"' })
    expect(refresh).toHaveBeenCalledOnce()
    expect(toast.success).toHaveBeenCalledWith('Your photo was saved.')
    expect(picker().value).toBe('')
    expect(screen.queryByRole('alert')).toBeNull()
    await waitFor(() => expect(button('Change photo')?.disabled).toBe(false))
  })

  it('removes the photo, going back to the initials', async () => {
    const sent = answering(200, { ...USER, photo: null }, { ETag: '"v2"' })
    shown(PHOTO)

    fireEvent.click(button('Remove photo')!)

    await waitFor(() => expect(button('Add a photo')).toBeTruthy())
    const request = sent.mock.calls[0][0] as Request
    expect([request.method, request.url]).toEqual(['DELETE', 'http://api.example.test/v0/users/me/photo/'])
    expect(request.headers.get('If-Match')).toBe('"v1"')
    expect(screen.queryByRole('img')).toBeNull()
    expect(toast.success).toHaveBeenCalledWith('Your photo was removed.')
  })

  it.each([
    ['too_big', 'That picture is too big: 10 MB at most.'],
    ['too_many_pixels', 'That picture has too many pixels. Save a smaller copy and pick that.'],
    ['not_an_image', "That isn't a picture we can use. Pick a JPEG, PNG or WebP."],
    ['empty', "Couldn't change your photo - try again."],
  ])('says in words why the server refused one as %s', async (code, words) => {
    answering(400, { photo: [{ message: 'The server says so.', code }] })
    shown()

    pick()

    expect((await screen.findByRole('alert')).textContent).toBe(words)
    expect(onSaved).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(button('Add a photo')?.disabled).toBe(false)
  })

  it.each([
    ['refused without a reason', () => answering(403, { detail: 'no' })],
    ['never answered', () => (globalThis.fetch = vi.fn(async () => Promise.reject(new TypeError('offline'))))],
    ['refused with no body', () => bodiless(503)],
    ['stale with no body', () => bodiless(412)],
    ['stale with nothing to show for it', () => answering(412, { current: null })],
    ['refused, naming the account all the same', () => answering(400, { current: USER })],
  ])('says it could not, %s', async (_case, answer) => {
    answer()
    shown()

    pick()

    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't change your photo - try again.")
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('takes a picture up to the most bytes, and sends none past it', async () => {
    expect(MAXIMUM_BYTES).toBe(10 * 1024 * 1024)
    const sent = answering(200, { ...USER, photo: null })
    shown()
    const sized = (size: number) => Object.defineProperty(new File(['png'], 'me.png'), 'size', { value: size })

    pick(sized(MAXIMUM_BYTES + 1))
    expect(screen.getByRole('alert').textContent).toBe('That picture is too big: 10 MB at most.')
    expect(sent).not.toHaveBeenCalled()

    pick(sized(MAXIMUM_BYTES))
    await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    // The reason for the one before is gone.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does nothing when the picker is closed with nothing picked', () => {
    const sent = answering(200)
    shown()

    fireEvent.change(picker(), { target: { files: [] } })
    fireEvent.change(picker(), { target: { files: null } })

    expect(sent).not.toHaveBeenCalled()
  })

  it('shows them as they are now when they were changed somewhere else, to try again from there', async () => {
    const current = { ...USER, first_name: 'Janet', photo: PATH }
    answering(412, { code: 'precondition_failed', current }, { ETag: '"v3"' })
    shown()

    pick()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Your profile was changed somewhere else. Here it is now - try again.'
    )
    expect(onSaved).toHaveBeenCalledWith({ ...current, etag: '"v3"' })
    expect(await screen.findByRole('img')).toBeTruthy()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('holds both buttons while it works', async () => {
    let answer: (response: Response) => void = () => {}
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise((resolve) => (answer = resolve)))
    shown(PHOTO)

    pick()

    await waitFor(() => expect(button('Change photo')?.disabled).toBe(true))
    expect(button('Remove photo')?.disabled).toBe(true)
    answer(Response.json({ detail: 'no' }, { status: 403 }))
    await waitFor(() => expect(button('Change photo')?.disabled).toBe(false))
  })
})
