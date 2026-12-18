import type React from 'react'

import { PeopleBulkActions } from '@/components/app-admin/PeopleBulkActions'
{%- if cookiecutter.personal_access_tokens != "excluded" %}
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
{%- endif %}
import { BulkSelection, RowBox } from '@/components/app/BulkSelection'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const originalFetch = globalThis.fetch
const answering = (status: number, body: string | null = '[]') => {
  const fetchMock = vi.fn(async (_request: RequestInfo | URL) => new Response(body, { status }))
  globalThis.fetch = fetchMock
  return fetchMock
}

function picked(actions: React.ReactNode) {
  render(
    <BulkSelection ids={['a', 'b']}>
      {actions}
      <RowBox id="a" label="Pick a" />
      <RowBox id="b" label="Pick b" />
    </BulkSelection>
  )
  fireEvent.click(screen.getByRole('checkbox', { name: 'Pick a' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Pick b' }))
}

async function confirm(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!)
}

describe('bulk actions', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it.each([
    ['Deactivate', false, 'Deactivated.'],
    ['Activate', true, 'Activated.'],
  ])('%s the picked people under a key, then reads the page again', async (name, isActive, said) => {
    const fetchMock = answering(200)
    picked(<PeopleBulkActions />)
    expect(screen.getByRole('toolbar').textContent).toContain('2 picked')

    await confirm(name)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(said))
    const request = fetchMock.mock.calls[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/users/set-active/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(JSON.parse(await request.text())).toEqual({ ids: ['a', 'b'], is_active: isActive })
    expect(refresh).toHaveBeenCalled()
  })

  it.each([
    ['Deactivate', 'Deactivate the picked people?', 'Nothing of theirs is deleted.', 'bg-destructive'],
    ['Activate', 'Activate the picked people?', 'They can sign in again.', 'bg-primary'],
  ])('asks before it does: %s', (name, title, hint, look) => {
    answering(200)
    picked(<PeopleBulkActions />)

    fireEvent.click(screen.getByRole('button', { name }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: title })).toBeTruthy()
    expect(dialog.textContent).toContain(hint)
    expect(within(dialog).getByRole('button', { name }).className).toContain(look)
  })

  it('asks again under a new key when the other change follows a failed one', async () => {
    const fetchMock = answering(500, '{}')
    picked(<PeopleBulkActions />)

    await confirm('Deactivate')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Nobody was changed - try again.'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick a' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick b' }))
    await confirm('Activate')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const [first, second] = fetchMock.mock.calls.map(([request]) => (request as Request).headers.get('Idempotency-Key'))
    expect(second).not.toBe(first)
  })

  it('says nobody was changed when that fails', async () => {
    answering(400, '{"detail": "No."}')
    picked(<PeopleBulkActions />)

    await confirm('Deactivate')

    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(refresh).not.toHaveBeenCalled()
  })
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('revokes the picked tokens at once', async () => {
    const fetchMock = answering(204, null)
    picked(<TokensBulkActions />)
    expect(screen.getByRole('toolbar').textContent).toContain('2 picked')

    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Revoke the picked tokens?' })).toBeTruthy()
    expect(dialog.textContent).toContain("Anything using them stops working at once. This can't be undone.")
    const revoke = within(dialog).getByRole('button', { name: 'Revoke' })
    expect(revoke.className).toContain('bg-destructive')
    fireEvent.click(revoke)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Revoked.'))
    expect(refresh).toHaveBeenCalled()
    const request = fetchMock.mock.calls[0][0] as Request
    expect(new URL(request.url).pathname).toBe('/v0/staff-personal-access-tokens/revoke/')
    expect(JSON.parse(await request.text())).toEqual({ ids: ['a', 'b'] })
  })

  it('says the tokens could not be revoked when that fails', async () => {
    answering(500, '{}')
    picked(<TokensBulkActions />)

    await confirm('Revoke')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't revoke it - try again."))
  })
{%- endif %}
})

describe('bulk actions on the way back from proving who is acting', () => {
  it('lets the people picked then sign in, or stops them', () =>
    afterProving(async (sent) => {
      returningFrom('people:set-active', { ids: ['a'], isActive: false }, '/people')
      render(
        <BulkSelection ids={['a']}>
          <PeopleBulkActions />
        </BulkSelection>
      )

      expect(await (await sent('POST', '/v0/users/set-active/')).json()).toMatchObject({ ids: ['a'], is_active: false })
    }))
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('revokes the tokens picked then', () =>
    afterProving(async (sent) => {
      returningFrom('staff-tokens:revoke-picked', ['a', 'b'], '/tokens')
      render(
        <BulkSelection ids={['a', 'b']}>
          <TokensBulkActions />
        </BulkSelection>
      )

      expect(JSON.stringify(await (await sent('POST', '/v0/staff-personal-access-tokens/revoke/')).json())).toContain(
        '"b"'
      )
    }))
{%- endif %}
})
