import { LabelForm } from '@/components/app-admin/LabelForm'

import { confirming, pressing } from '@/__tests__/support/confirming'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const push = vi.fn()
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }))

const PRESS = { id: 'l1', slug: 'press', name: 'Press', reason: 'Writes about us.' } as NonNullable<
  Parameters<typeof LabelForm>[0]['label']
>

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

function answering(status: number, body: unknown) {
  const sent = vi.fn(
    async (_request: Request) =>
      new Response(body === null ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  globalThis.fetch = sent as unknown as typeof fetch
  return () => sent.mock.calls[0][0]
}

describe('LabelForm', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('makes a label, naming it for code after its name, then goes back to the list', async () => {
    const sent = answering(201, PRESS)
    render(<LabelForm />)

    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    await userEvent.type(field('Name'), '  Crème & Co, 2nd! ')
    expect(field('Short name for code').value).toBe('creme-co-2nd')
    await userEvent.type(field('Reason'), 'Buys a lot.')
    await userEvent.click(button('Create'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/labels/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({ name: '  Crème & Co, 2nd! ', slug: 'creme-co-2nd', reason: 'Buys a lot.' })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(push).toHaveBeenCalledWith('/labels')
    expect(button('Create').disabled).toBe(true)
  })

  it('leaves the short name alone once somebody typed one, and never makes one too long', async () => {
    render(<LabelForm />)

    await userEvent.type(field('Name'), 'a'.repeat(60))
    expect(field('Short name for code').value).toBe('a'.repeat(50))
    await userEvent.clear(field('Short name for code'))
    await userEvent.type(field('Short name for code'), 'mine')
    await userEvent.type(field('Name'), 'b')

    expect(field('Short name for code').value).toBe('mine')
  })

  it('says under the short name and the reason what each is for', () => {
    render(<LabelForm />)

    const hint = (name: string) => document.getElementById(field(name).getAttribute('aria-describedby')!)?.textContent
    expect(hint('Short name for code')).toMatch(/^Letters, numbers and dashes\./)
    expect(hint('Reason')).toMatch(/^Why an account gets it/)
  })

  it('changes a label against the version it opened on, then reads the page again', async () => {
    const sent = answering(200, PRESS)
    render(<LabelForm label={PRESS} etag={'"7"'} />)

    expect([field('Name').value, field('Short name for code').value, field('Reason').value]).toEqual([
      'Press',
      'press',
      'Writes about us.',
    ])
    await userEvent.type(field('Name'), ' people')
    await userEvent.click(button('Save'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['PATCH', '/v0/labels/l1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    // Links to a filtered list keep working: renaming leaves the short name as it was.
    expect(await request.json()).toEqual({ name: 'Press people', slug: 'press', reason: 'Writes about us.' })
    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(button('Save').disabled).toBe(false)
  })

  it('starts a label that says no reason with none', () => {
    const unsaid = { ...PRESS, reason: undefined }
    render(<LabelForm label={unsaid} etag={'"7"'} />)

    expect(field('Reason').value).toBe('')
  })

  it('deletes a label against the version it opened on, then goes back to the list', async () => {
    const sent = answering(204, null)
    render(<LabelForm label={PRESS} etag={'"7"'} />)

    await confirming(button('Delete'), "Delete “Press”?It is taken off everything that has it. This can't be undone.")

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/labels/l1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(toast.success).toHaveBeenCalledWith('Label deleted.')
    expect(push).toHaveBeenCalledWith('/labels')
    expect(button('Delete').disabled).toBe(true)
  })

  it.each(['Save', 'Delete'])('reads the page again when %s finds it changed since', async (act) => {
    answering(412, { detail: 'Changed.', code: 'precondition_failed', current: PRESS })
    render(<LabelForm label={PRESS} etag={'"7"'} />)

    await pressing(button(act))

    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('says so in its own words when saving or deleting fails with nothing to show', async () => {
    answering(500, null)
    render(<LabelForm label={PRESS} etag={'"7"'} />)

    await userEvent.click(button('Save'))
    await confirming(button('Delete'))

    expect(toast.error).toHaveBeenCalledWith('Could not save the label.')
    expect(toast.error).toHaveBeenCalledWith('Could not delete the label.')
  })

  it('makes it as it was asked, once they are back from proving it is them', () =>
    afterProving(async (sent) => {
      const changes = { name: 'Press', slug: 'press', reason: '' }
      returningFrom('labels:save', { changes, version: null }, '/labels/new')
      render(<LabelForm />)

      expect(await (await sent('POST', '/v0/labels/')).json()).toEqual(changes)
    }))
})
