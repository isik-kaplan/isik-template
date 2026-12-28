import { ExportDataButton } from '@/components/app-admin/ExportDataButton'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const BOB = { id: '0193d0c0-0000-7000-8000-000000000002', name: 'Bob' }

const confirmButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Prepare it' })

async function open() {
  await userEvent.click(screen.getByRole('button', { name: 'Prepare their data' }))
  return screen.findByRole('dialog')
}

describe('ExportDataButton', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    document.cookie = 'csrftoken=token'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('names the person and says who gets it before it does anything', async () => {
    globalThis.fetch = vi.fn()
    render(<ExportDataButton person={BOB} />)

    const dialog = await open()

    expect(dialog.textContent).toContain("Prepare a copy of Bob's data?")
    expect(dialog.textContent).toContain(
      "It holds what their account holds, with the files they uploaded. They're told at their own address when it's ready, and only they can download it: you never see what's in it."
    )
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('asks for that person under a key, held shut meanwhile, says so and reads the page again', async () => {
    let answer!: (response: Response) => void
    globalThis.fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)))
    render(<ExportDataButton person={BOB} />)
    await open()

    await userEvent.click(confirmButton())

    expect(confirmButton().disabled).toBe(true)
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledOnce())
    const [request] = vi.mocked(globalThis.fetch).mock.calls[0] as [Request]
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', `/v0/users/${BOB.id}/data-export/`])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    answer(new Response('{}', { status: 202, headers: { 'Content-Type': 'application/json' } }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('A copy is being prepared for Bob.'))
    expect(refresh).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it.each([
    [409, 'Not now: one is being prepared, or was made not long ago.'],
    [500, "Couldn't prepare it - try again."],
  ])('says why not on a %s, and stays open to try again', async (status, said) => {
    globalThis.fetch = vi.fn(
      async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json' } })
    )
    render(<ExportDataButton person={BOB} />)
    await open()

    await userEvent.click(confirmButton())

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(said))
    expect(confirmButton().disabled).toBe(false)
    expect(refresh).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('resumes on the way back from proving it is them', () =>
    afterProving(async (sent) => {
      returningFrom('data-export:ask-for', { person: BOB }, '/people/u2')
      render(<ExportDataButton person={BOB} />)

      await sent('POST', `/v0/users/${BOB.id}/data-export/`)
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
    }))
})
