import { EmailDomainListForm } from '@/components/app-admin/EmailDomainListForm'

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

type List = NonNullable<Parameters<typeof EmailDomainListForm>[0]['list']>
const URL_OF_IT = 'https://lists.example.test/all.txt'
const TYPED = { id: 'd1', name: 'Ours', effect: 'allow', url: '', text: 'a.test' } as List
const LINKED = { id: 'd2', name: 'Theirs', effect: 'refuse', url: URL_OF_IT, text: '' } as List

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const hint = (name: string) => document.getElementById(field(name).getAttribute('aria-describedby')!)?.textContent

function answering(status: number, body: unknown = {}) {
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

describe('EmailDomainListForm', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('makes a list typed in, refusing unless told otherwise, then goes back to the lists', async () => {
    const sent = answering(201)
    render(<EmailDomainListForm />)

    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Typed in here' })).toHaveProperty('checked', true)
    expect(screen.getByRole('group', { name: 'Where the domains come from' })).toBeTruthy()
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Refuse', 'Always allow'])
    expect([field('Name').value, field('What it does').value, field('Domains').value]).toEqual(['', 'refuse', ''])
    await userEvent.type(field('Name'), 'Ours')
    await userEvent.type(field('Domains'), 'a.test')
    await userEvent.click(button('Create'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/email-domain-lists/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({ name: 'Ours', effect: 'refuse', url: '', text: 'a.test' })
    expect(toast.success).toHaveBeenCalledWith('Saved.')
    expect(push).toHaveBeenCalledWith('/email-domains')
    expect(button('Create').disabled).toBe(true)
  })

  it('makes one from a link, leaving out what was typed before', async () => {
    const sent = answering(201)
    render(<EmailDomainListForm />)

    await userEvent.type(field('Name'), 'Theirs')
    await userEvent.selectOptions(field('What it does'), 'Always allow')
    await userEvent.type(field('Domains'), 'a.test')
    await userEvent.click(screen.getByRole('radio', { name: 'A link, read every day' }))
    expect(screen.queryByLabelText('Domains')).toBeNull()
    expect(screen.queryByLabelText('Fill from a file')).toBeNull()
    await userEvent.type(field('Link'), URL_OF_IT)
    await userEvent.click(button('Create'))

    expect(await sent().json()).toEqual({ name: 'Theirs', effect: 'allow', url: URL_OF_IT, text: '' })
  })

  it('fills the domains from a file, and leaves them when none was picked', async () => {
    render(<EmailDomainListForm />)
    // jsdom's File has no text().
    const file = Object.assign(new File([''], 'domains.txt', { type: 'text/plain' }), {
      text: async () => 'b.test\nc.test',
    })

    await userEvent.upload(field('Fill from a file'), file)
    await vi.waitFor(() => expect(field('Domains').value).toBe('b.test\nc.test'))
    await userEvent.upload(field('Fill from a file'), [])

    expect(field('Domains').value).toBe('b.test\nc.test')
  })

  it('says under each field what it takes', async () => {
    render(<EmailDomainListForm />)

    expect(hint('What it does')).toMatch(/^A domain on a list that always allows is let in/)
    expect(hint('Domains')).toMatch(/^A domain a line/)
    await userEvent.click(screen.getByRole('radio', { name: 'A link, read every day' }))
    expect(hint('Link')).toMatch(/^Plain text at a public https address/)
  })

  it('changes a list against the version it opened on, then reads the page again', async () => {
    const sent = answering(200, TYPED)
    render(<EmailDomainListForm list={TYPED} etag={'"7"'} />)

    expect([field('Name').value, field('What it does').value, field('Domains').value]).toEqual([
      'Ours',
      'allow',
      'a.test',
    ])
    await userEvent.type(field('Name'), ' too')
    await userEvent.click(button('Save'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['PATCH', '/v0/email-domain-lists/d1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(await request.json()).toEqual({ name: 'Ours too', effect: 'allow', url: '', text: 'a.test' })
    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(button('Save').disabled).toBe(false)
  })

  it('opens one from a link on its link, and may turn it into one typed in', async () => {
    const sent = answering(200, LINKED)
    render(<EmailDomainListForm list={LINKED} etag={'"7"'} />)

    expect(screen.getByRole('radio', { name: 'A link, read every day' })).toHaveProperty('checked', true)
    expect(field('Link').value).toBe(URL_OF_IT)
    await userEvent.click(screen.getByRole('radio', { name: 'Typed in here' }))
    await userEvent.type(field('Domains'), 'b.test')
    await userEvent.click(button('Save'))

    expect(await sent().json()).toEqual({ name: 'Theirs', effect: 'refuse', url: '', text: 'b.test' })
  })

  it('deletes a list against the version it opened on, then goes back to the lists', async () => {
    const sent = answering(204, null)
    render(<EmailDomainListForm list={TYPED} etag={'"7"'} />)

    await confirming(button('Delete'), "Delete “Ours”?Its rules stop applying at once. This can't be undone.")

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/email-domain-lists/d1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(toast.success).toHaveBeenCalledWith('List deleted.')
    expect(push).toHaveBeenCalledWith('/email-domains')
    expect(button('Delete').disabled).toBe(true)
  })

  it.each(['Save', 'Delete'])('reads the page again when %s finds it changed since', async (act) => {
    answering(412, { detail: 'Changed.', code: 'precondition_failed', current: TYPED })
    render(<EmailDomainListForm list={TYPED} etag={'"7"'} />)

    await pressing(button(act))

    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('says so in its own words when saving or deleting fails with nothing to show', async () => {
    answering(500, null)
    render(<EmailDomainListForm list={TYPED} etag={'"7"'} />)

    await userEvent.click(button('Save'))
    await confirming(button('Delete'))

    expect(toast.error).toHaveBeenCalledWith('Could not save the list.')
    expect(toast.error).toHaveBeenCalledWith('Could not delete the list.')
  })

  it('makes it as it was asked, once they are back from proving it is them', () =>
    afterProving(async (sent) => {
      const changes = { name: 'Ours', effect: 'refuse', url: '', text: 'a.test' }
      returningFrom('email-domains:save', { changes, version: null }, '/email-domains/new')
      render(<EmailDomainListForm />)

      expect(await (await sent('POST', '/v0/email-domain-lists/')).json()).toEqual(changes)
    }))
})
