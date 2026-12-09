import { NewDraftButton } from '@/components/app-admin/NewDraftButton'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

describe('NewDraftButton', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    [null, { document: 'terms-of-service', requires_reacceptance: true }],
    ['2', { document: 'terms-of-service', requires_reacceptance: true, from_version: '2' }],
  ])('starts a draft from version %s with the label it will get, and opens it', async (fromVersion, body) => {
    const fetchMock = vi.fn(async (_request: Request) => new Response(JSON.stringify({ id: 'v9' }), { status: 201 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    render(<NewDraftButton document="terms-of-service" fromVersion={fromVersion} nextLabel="3" />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))
    expect(within(await screen.findByRole('dialog')).getByRole('heading', { name: 'New draft' })).toBeTruthy()
    expect(await screen.findByText('It will be version 3.')).toBeTruthy()
    expect(screen.queryByLabelText('Version')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Start draft' }))

    const request = fetchMock.mock.calls[0][0]
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/document-versions/'])
    expect(await request.json()).toEqual(body)
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Draft started.')
    expect(push).toHaveBeenCalledWith('/documents/v9')
    // Held while the page it opens loads, so a second click starts no second draft.
    expect(screen.getByRole('button', { name: 'Start draft' }).hasAttribute('disabled')).toBe(true)
  })

  it('asks for the label where the document has them typed in, and whether people agree again', async () => {
    const fetchMock = vi.fn(async (_request: Request) => new Response(JSON.stringify({ id: 'v9' }), { status: 201 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    render(<NewDraftButton document="terms-of-service" fromVersion="1.0.0" nextLabel={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))
    const start = await screen.findByRole('button', { name: 'Start draft' })
    expect(start.hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('dialog').textContent).not.toContain('It will be version')
    await userEvent.type(screen.getByLabelText('Version'), '  ')
    expect(start.hasAttribute('disabled')).toBe(true)
    await userEvent.clear(screen.getByLabelText('Version'))
    expect(screen.getByText('It must come after every earlier version, like 2.1.0.')).toBeTruthy()
    await userEvent.type(screen.getByLabelText('Version'), ' 1.1.0 ')
    const reaccept = screen.getByLabelText('People must agree to it again') as HTMLInputElement
    expect(reaccept.checked).toBe(true)
    await userEvent.click(reaccept)
    await userEvent.click(start)

    expect(await fetchMock.mock.calls[0][0].json()).toEqual({
      document: 'terms-of-service',
      requires_reacceptance: false,
      from_version: '1.0.0',
      label: '1.1.0',
    })
  })

  it('says why the draft could not be started, and stays', async () => {
    const refused = {
      detail: "A new version comes after every other - 1.0.0 doesn't come after 1.0.0.",
      code: 'label_not_higher',
    }
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(refused), { status: 400 }))
    render(<NewDraftButton document="terms-of-service" fromVersion={null} nextLabel={null} />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))
    await userEvent.type(await screen.findByLabelText('Version'), '1.0.0')
    await userEvent.click(screen.getByRole('button', { name: 'Start draft' }))

    expect(toast.error).toHaveBeenCalledWith(refused.detail)
    expect(push).not.toHaveBeenCalled()
  })

  it('says so in its own words when the refusal gives none', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 400 }))
    render(<NewDraftButton document="terms-of-service" fromVersion={null} nextLabel="1" />)

    await userEvent.click(screen.getByRole('button', { name: 'New draft' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Start draft' }))

    expect(toast.error).toHaveBeenCalledWith("The draft couldn't be started.")
    expect(push).not.toHaveBeenCalled()
  })
})
