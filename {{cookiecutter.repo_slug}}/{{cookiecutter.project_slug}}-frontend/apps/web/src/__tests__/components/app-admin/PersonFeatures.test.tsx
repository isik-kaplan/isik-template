import { PersonFeatures } from '@/components/app-admin/PersonFeatures'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Props = Parameters<typeof PersonFeatures>[0]
const DECLARED = [
  { name: 'webhooks', label: 'Webhooks', description: '', holders: 1 },
  { name: 'long_lived_tokens', label: 'Long-lived tokens', description: '', holders: 0 },
] as Props['declared']
const GRANTS = [
  { id: 'g1', feature: 'webhooks', source: 'staff', expires_at: '2027-01-02T00:00:00Z', status: 'active' },
  { id: 'g2', feature: 'retired', source: 'trial', expires_at: null, status: 'revoked' },
] as unknown as Props['grants']

function answering(...statuses: number[]) {
  const fetchMock = vi.fn(async () => {
    const status = statuses.shift()!
    return new Response(status === 204 ? null : '{}', { status })
  })
  globalThis.fetch = fetchMock
  return fetchMock
}

async function sent(fetchMock: ReturnType<typeof vi.fn>) {
  const request = fetchMock.mock.calls[0][0] as Request
  return { method: request.method, path: new URL(request.url).pathname, body: await request.text() }
}

describe('PersonFeatures', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('lists the grants by label, source and end, with revoke on the active ones for whoever may grant', () => {
    render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant />)

    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'WebhooksStaff · Jan 2, 2027ActiveRevoke',
      'retiredTrial · No endRevoked',
    ])
    expect(within(rows[0]).getByText('Active').getAttribute('data-variant')).toBe('secondary')
    expect(within(rows[1]).getByText('Revoked').getAttribute('data-variant')).toBe('outline')
    expect(screen.getByRole('region', { name: 'Features' }).textContent).toContain(
      'What this person may use beyond the basics.'
    )
  })

  it('offers nothing to change to whoever may only read', () => {
    render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant={false} />)

    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('says so when there are no grants, and offers no grant without a declared feature', () => {
    render(<PersonFeatures holder="u2" grants={[]} declared={[]} mayGrant />)

    expect(screen.getByText('No features granted.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Grant' })).toBeNull()
  })

  it('grants the chosen feature until the chosen day, then reads the page again', async () => {
    const fetchMock = answering(201)
    render(<PersonFeatures holder="u2" grants={[]} declared={DECLARED} mayGrant />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))
    expect(
      within(screen.getByRole('region', { name: 'Grant a feature' })).getByRole('heading', { name: 'Grant a feature' })
    ).toBeTruthy()
    await userEvent.selectOptions(screen.getByLabelText('Feature'), 'long_lived_tokens')
    await userEvent.type(screen.getByLabelText('Until (empty for no end)'), '2027-03-04')
    await userEvent.click(screen.getAllByRole('button', { name: 'Grant' }).at(-1)!)

    const request = await sent(fetchMock)
    expect([request.method, request.path]).toEqual(['POST', '/v0/feature-grants/'])
    expect(JSON.parse(request.body)).toEqual({
      holder: 'u2',
      feature: 'long_lived_tokens',
      reference: '',
      expires_at: new Date('2027-03-04').toISOString(),
    })
    expect(toast.success).toHaveBeenCalledWith('Granted.')
    expect(refresh).toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: 'Grant a feature' })).toBeNull()
  })

  it('starts on the first feature declared, even one declared after the first read', async () => {
    const { rerender } = render(<PersonFeatures holder="u2" grants={[]} declared={[]} mayGrant />)
    rerender(<PersonFeatures holder="u2" grants={[]} declared={DECLARED} mayGrant />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))

    expect((screen.getByLabelText('Feature') as HTMLSelectElement).value).toBe('webhooks')
    const grant = within(screen.getByRole('region', { name: 'Grant a feature' })).getByRole('button', { name: 'Grant' })
    expect(grant.hasAttribute('disabled')).toBe(false)
  })

  it('grants for good when no day is chosen', async () => {
    const fetchMock = answering(201)
    render(<PersonFeatures holder="u2" grants={[]} declared={DECLARED} mayGrant />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Grant' }).at(-1)!)

    expect(JSON.parse((await sent(fetchMock)).body).expires_at).toBeNull()
  })

  it('revokes a grant, and says so in its own words when that fails', async () => {
    const fetchMock = answering(204)
    const { unmount } = render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant />)

    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))

    expect(await sent(fetchMock)).toMatchObject({ method: 'DELETE', path: '/v0/feature-grants/g1/' })
    expect(toast.success).toHaveBeenCalledWith('Revoked.')
    expect(refresh).toHaveBeenCalled()
    unmount()

    answering(500)
    render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant />)
    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    expect(toast.error).toHaveBeenCalledWith("That didn't work - try again.")
  })
})

describe('PersonFeatures on the way back from proving who is acting', () => {
  it('grants the feature as it was asked', () =>
    afterProving(async (sent) => {
      const asked = { holder: 'u2', feature: 'webhooks', reference: '', expires_at: null }
      returningFrom('features:grant', asked, '/people/u2')
      render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant />)

      expect(await (await sent('POST', '/v0/feature-grants/')).json()).toEqual(asked)
    }))

  it('revokes the grant it was asked for', () =>
    afterProving(async (sent) => {
      returningFrom('features:revoke', 'g1', '/people/u2')
      render(<PersonFeatures holder="u2" grants={GRANTS} declared={DECLARED} mayGrant />)

      await sent('DELETE', '/v0/feature-grants/g1/')
    }, null))
})
