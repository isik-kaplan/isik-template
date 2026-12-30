import { WebhookEndpoints } from '@/components/app-webhooks/WebhookEndpoints'

import { confirming, pressing } from '@/__tests__/support/confirming'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Props = Parameters<typeof WebhookEndpoints>[0]
type Endpoint = Props['endpoints'][number]
type Kind = Props['kinds'][number]

function endpoint(fields: Partial<Endpoint> = {}): Endpoint {
  return {
    id: 'e1',
    url: 'https://a.test/hook',
    is_active: true,
    kinds: [{ kind: 'account_changed' }],
    inert_kinds: [],
    consecutive_failures: 0,
    parked_at: null,
    webhook_version: 1,
    secret: null,
    updated_at: '2001-01-02T03:04:05Z',
    ...fields,
  }
}

const BY_WEBHOOK = { webhook: { policy: 'mandatory' } }

const KINDS = [
  { kind: 'account_changed', label: 'Changes to an account', channels: BY_WEBHOOK },
  { kind: 'token_created', label: null, channels: BY_WEBHOOK },
] as unknown as Kind[]

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function answering(status: number, body: unknown = {}) {
  const fetchMock = vi.fn(async () => jsonResponse(status, body))
  globalThis.fetch = fetchMock as never
  return fetchMock
}

function sent(fetchMock: ReturnType<typeof vi.fn>, index = 0) {
  const [request] = fetchMock.mock.calls[index] as unknown as [Request]
  return {
    method: request.method,
    path: new URL(request.url).pathname,
    key: request.headers.get('Idempotency-Key'),
    version: request.headers.get('If-Match'),
    request,
  }
}

const row = () => screen.getByRole('listitem')

describe('WebhookEndpoints', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('says when there are none, and offers every kind by its label, or its name without one', () => {
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    const list = screen.getByRole('region', { name: 'Endpoints' })
    expect(list.textContent).toContain('Where your notices are sent now.')
    expect(list.textContent).toContain('No endpoints yet.')
    expect(screen.getByRole('region', { name: 'Add an endpoint' }).textContent).toContain('signed with a secret')
    expect(screen.getByRole('group', { name: 'What it is sent' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Changes to an account/ })).toBeTruthy()
    expect(screen.getAllByText('token_created')).toHaveLength(2)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers only the kinds that go out by webhook', () => {
    const inboxOnly = { kind: 'settings_forced', label: 'Settings forced', channels: { webhook: { policy: 'never' } } }
    render(<WebhookEndpoints endpoints={[]} kinds={[...KINDS, inboxOnly] as unknown as Kind[]} mayChange />)

    expect(screen.getByRole('checkbox', { name: /Changes to an account/ })).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Settings forced/ })).toBeNull()
  })

  it('shows each endpoint with what it is sent, by label where there is one', () => {
    render(
      <WebhookEndpoints
        mayChange
        endpoints={[endpoint({ kinds: [{ kind: 'account_changed' }, { kind: 'retired_kind' }] })]}
        kinds={KINDS}
      />
    )

    expect(within(row()).getByText('https://a.test/hook')).toBeTruthy()
    expect(within(row()).getByText('Changes to an account, retired_kind')).toBeTruthy()
    expect(within(row()).getByText('Active')).toBeTruthy()
    expect(within(row()).getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(within(row()).queryByRole('button', { name: 'Send again' })).toBeNull()
  })

  it('shows the endpoints with nothing to do to them, nor a way to add one, to whoever may not change them', () => {
    render(
      <WebhookEndpoints endpoints={[endpoint({ parked_at: '2001-01-02T03:04:05Z' })]} kinds={KINDS} mayChange={false} />
    )

    expect(within(row()).getByText('https://a.test/hook')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toEqual([])
    expect(screen.queryByLabelText('URL')).toBeNull()
  })

  it('shows an endpoint that names no kinds with none listed', () => {
    const { kinds: _, ...bare } = endpoint()
    render(<WebhookEndpoints endpoints={[bare as Endpoint]} kinds={KINDS} mayChange />)

    expect(row().querySelector('p')?.textContent).toBe('')
  })

  it('says an endpoint is paused, and offers to resume it', () => {
    render(<WebhookEndpoints endpoints={[endpoint({ is_active: false })]} kinds={KINDS} mayChange />)

    expect(within(row()).getByText('Paused')).toBeTruthy()
    expect(within(row()).getByRole('button', { name: 'Resume' })).toBeTruthy()
  })

  describe('with more than one webhook version', () => {
    const versions = {
      current: 3,
      oldest: 1,
      changes: [
        { version: 2, note: 'the amount is an object', kinds: ['account_changed'] },
        { version: 3, note: 'the name went', kinds: ['token_created'] },
      ],
    }

    it('says which one an endpoint is sent and what has changed since, and moves it to the newest', async () => {
      const fetchMock = answering(200)
      render(
        <WebhookEndpoints endpoints={[endpoint({ webhook_version: 2 })]} kinds={KINDS} versions={versions} mayChange />
      )

      expect(row().textContent).toContain('Webhook version 2.Version 3: the name went')
      expect(row().textContent).not.toContain('the amount is an object')
      await userEvent.click(within(row()).getByRole('button', { name: 'Move to version 3' }))

      const { method, path, version, request } = sent(fetchMock)
      expect([method, path, version]).toEqual(['PATCH', '/v0/notifications/endpoints/e1/', '*'])
      expect(await request.json()).toEqual({ webhook_version: 3 })
      expect(toast.success).toHaveBeenCalledWith('It is sent version 3 from now on.')
    })

    it('takes one on the newest a version back', async () => {
      const fetchMock = answering(503)
      render(
        <WebhookEndpoints endpoints={[endpoint({ webhook_version: 3 })]} kinds={KINDS} versions={versions} mayChange />
      )

      expect(row().textContent).not.toContain('Version 3:')
      await userEvent.click(within(row()).getByRole('button', { name: 'Back to version 2' }))

      expect(await sent(fetchMock).request.json()).toEqual({ webhook_version: 2 })
      expect(toast.error).toHaveBeenCalledWith('Could not change the endpoint.')
    })

    it('only says it to whoever may not change them, and nothing while there is one version', () => {
      const { rerender } = render(
        <WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} versions={versions} mayChange={false} />
      )
      expect(row().textContent).toContain('Webhook version 1.')
      expect(within(row()).queryByRole('button')).toBeNull()

      const one = { current: 1, oldest: 1, changes: [] }
      rerender(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} versions={one} mayChange />)
      expect(row().textContent).not.toContain('ersion')
    })
  })

  it('says a parked endpoint is parked, how many failures put it there, and offers to send again', () => {
    const { rerender } = render(
      <WebhookEndpoints
        mayChange
        endpoints={[endpoint({ parked_at: '2001-01-02T03:04:05Z', consecutive_failures: 5 })]}
        kinds={KINDS}
      />
    )
    expect(within(row()).getByText('Parked after 5 failures')).toBeTruthy()
    expect(within(row()).getByRole('button', { name: 'Send again' })).toBeTruthy()

    rerender(
      <WebhookEndpoints
        mayChange
        endpoints={[endpoint({ parked_at: '2001-01-02T03:04:05Z', consecutive_failures: 1 })]}
        kinds={KINDS}
      />
    )
    expect(within(row()).getByText('Parked after 1 failure')).toBeTruthy()
  })

  it('asks for a full URL and at least one kind before sending anything', async () => {
    const fetchMock = answering(201)
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    await userEvent.type(screen.getByLabelText('URL'), 'not a url')
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    const [url, kinds] = screen.getAllByRole('alert')
    expect(url.textContent).toBe('Enter a full URL, like https://example.com/webhooks.')
    expect(screen.getByLabelText('URL').getAttribute('aria-describedby')).toBe(url.id)
    expect(kinds.textContent).toBe('Choose at least one kind of notification.')
    expect(document.querySelector('fieldset')!.getAttribute('aria-describedby')).toBe(kinds.id)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks for a kind alone when the URL is fine', async () => {
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    await userEvent.type(screen.getByLabelText('URL'), 'https://b.test/hook')
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    expect(screen.getByText('Choose at least one kind of notification.')).toBeTruthy()
    expect(screen.queryByText('Enter a full URL, like https://example.com/webhooks.')).toBeNull()
  })

  it('asks for a URL alone when a kind is chosen', async () => {
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    await userEvent.click(screen.getByRole('checkbox', { name: /Changes to an account/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
      'Enter a full URL, like https://example.com/webhooks.',
    ])
  })

  it('registers an endpoint for the kinds ticked, under a key, and shows its secret once', async () => {
    const fetchMock = answering(201, endpoint({ id: 'e9', secret: 'the-secret' }))
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    await userEvent.type(screen.getByLabelText('URL'), 'https://b.test/hook')
    await userEvent.click(screen.getByRole('checkbox', { name: /Changes to an account/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    const request = sent(fetchMock)
    expect(request).toMatchObject({ method: 'POST', path: '/v0/notifications/endpoints/' })
    expect(request.key).toBeTruthy()
    expect(await request.request.json()).toEqual({ url: 'https://b.test/hook', kinds: [{ kind: 'account_changed' }] })
    const issued = screen.getByRole('status')
    expect(within(issued).getByText('Signing secret')).toBeTruthy()
    expect(within(issued).getByText('Copy it now: it is not shown again. Each request is signed with it.')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: 'Show' }))
    expect(within(issued).getByText('the-secret')).toBeTruthy()
    expect(
      within(issued)
        .getAllByRole('button')
        .map(({ textContent }) => textContent)
    ).toEqual(['Copy', 'Hide'])
    expect((screen.getByLabelText('URL') as HTMLInputElement).value).toBe('')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('says so when the endpoint could not be registered, and keeps what was typed', async () => {
    answering(500)
    render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

    await userEvent.type(screen.getByLabelText('URL'), 'https://b.test/hook')
    await userEvent.click(screen.getByRole('checkbox', { name: /Changes to an account/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    expect(toast.error).toHaveBeenCalledWith('Could not add the endpoint.')
    expect((screen.getByLabelText('URL') as HTMLInputElement).value).toBe('https://b.test/hook')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    ['Pause', endpoint(), 'PATCH', '/v0/notifications/endpoints/e1/', { is_active: false }],
    ['Resume', endpoint({ is_active: false }), 'PATCH', '/v0/notifications/endpoints/e1/', { is_active: true }],
    [
      'Send again',
      endpoint({ parked_at: '2001-01-02T03:04:05Z' }),
      'POST',
      '/v0/notifications/endpoints/e1/unpark/',
      null,
    ],
    ['Delete', endpoint(), 'DELETE', '/v0/notifications/endpoints/e1/', null],
  ])(
    '%s sends against whatever version is current, under a key, then reads the page again',
    async (name, shown, method, path, body) => {
      const fetchMock = answering(200, shown)
      render(<WebhookEndpoints endpoints={[shown]} kinds={KINDS} mayChange />)

      await pressing(within(row()).getByRole('button', { name }))

      const request = sent(fetchMock)
      expect(request).toMatchObject({ method, path, version: '*' })
      expect(request.key).toBeTruthy()
      if (body) expect(await request.request.json()).toEqual(body)
      expect(refresh).toHaveBeenCalledOnce()
      expect(screen.queryByRole('status')).toBeNull()
    }
  )

  it('says what deleting one ends', async () => {
    answering(200, endpoint())
    render(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} mayChange />)

    await confirming(
      within(row()).getByRole('button', { name: 'Delete' }),
      `Delete this endpoint?Nothing is sent to ${endpoint().url} any more, and its secret is gone. This can't be undone.`
    )
  })

  it.each([
    ['Pause', endpoint(), 'Could not change the endpoint.'],
    ['Send again', endpoint({ parked_at: '2001-01-02T03:04:05Z' }), 'Could not change the endpoint.'],
    ['New secret', endpoint(), 'Could not change the endpoint.'],
    ['Delete', endpoint(), 'Could not delete the endpoint.'],
  ])('says so when %s fails, and reads nothing again', async (name, shown, message) => {
    answering(500)
    render(<WebhookEndpoints endpoints={[shown]} kinds={KINDS} mayChange />)

    await pressing(within(row()).getByRole('button', { name }))

    expect(toast.error).toHaveBeenCalledWith(message)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('sends a retry of the same act under the same key, and a new act under a new one', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(500, {}))
      .mockResolvedValueOnce(jsonResponse(200, endpoint()))
      .mockResolvedValueOnce(jsonResponse(200, endpoint()))
    globalThis.fetch = fetchMock as never
    render(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} mayChange />)

    await userEvent.click(within(row()).getByRole('button', { name: 'Pause' }))
    await userEvent.click(within(row()).getByRole('button', { name: 'Pause' }))
    await userEvent.click(within(row()).getByRole('button', { name: 'Pause' }))

    expect(sent(fetchMock, 1).key).toBe(sent(fetchMock, 0).key)
    expect(sent(fetchMock, 2).key).not.toBe(sent(fetchMock, 1).key)
  })

  it('keys a pause of one endpoint apart from a pause of another', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(500, {}))
      .mockResolvedValueOnce(jsonResponse(200, endpoint()))
    globalThis.fetch = fetchMock as never
    render(
      <WebhookEndpoints
        endpoints={[endpoint(), endpoint({ id: 'e2', url: 'https://c.test/hook' })]}
        kinds={KINDS}
        mayChange
      />
    )
    const [first, second] = screen.getAllByRole('listitem')

    await userEvent.click(within(first).getByRole('button', { name: 'Pause' }))
    await userEvent.click(within(second).getByRole('button', { name: 'Pause' }))

    expect(sent(fetchMock, 1).path).toBe('/v0/notifications/endpoints/e2/')
    expect(sent(fetchMock, 1).key).not.toBe(sent(fetchMock, 0).key)
  })

  it('rotates the secret, shows the new one, and then stops signing with the old', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, endpoint({ secret: 'new-secret' })))
      .mockResolvedValueOnce(jsonResponse(200, endpoint()))
    globalThis.fetch = fetchMock as never
    render(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} mayChange />)

    await userEvent.click(within(row()).getByRole('button', { name: 'New secret' }))

    expect(sent(fetchMock, 0)).toMatchObject({ method: 'POST', path: '/v0/notifications/endpoints/e1/rotate-secret/' })
    const issued = screen.getByRole('status')
    await userEvent.click(await screen.findByRole('button', { name: 'Show' }))
    expect(within(issued).getByText('new-secret')).toBeTruthy()
    expect(within(issued).getByText('Requests are signed with the old secret too, until you stop it.')).toBeTruthy()

    await userEvent.click(within(issued).getByRole('button', { name: 'Stop signing with the old secret' }))

    expect(sent(fetchMock, 1)).toMatchObject({
      method: 'POST',
      path: '/v0/notifications/endpoints/e1/finish-rotation/',
      version: '*',
    })
    expect(sent(fetchMock, 1).key).toBeTruthy()
    expect(within(screen.getByRole('status')).getByText('new-secret')).toBeTruthy()
    expect(
      within(screen.getByRole('status'))
        .getAllByRole('button')
        .map(({ textContent }) => textContent)
    ).toEqual(['Copy', 'Hide'])
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('keeps offering to stop the old secret when stopping it failed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, endpoint({ secret: 'new-secret' })))
      .mockResolvedValueOnce(jsonResponse(500, {}))
    globalThis.fetch = fetchMock as never
    render(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} mayChange />)

    await userEvent.click(within(row()).getByRole('button', { name: 'New secret' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop signing with the old secret' }))

    expect(toast.error).toHaveBeenCalledWith('Could not change the endpoint.')
    expect(screen.getByRole('button', { name: 'Stop signing with the old secret' })).toBeTruthy()
  })

  it('holds every action while one is in flight', async () => {
    globalThis.fetch = vi.fn(() => new Promise<Response>(() => {})) as never
    render(<WebhookEndpoints endpoints={[endpoint({ parked_at: '2001-01-02T03:04:05Z' })]} kinds={KINDS} mayChange />)

    await userEvent.click(within(row()).getByRole('button', { name: 'Pause' }))

    for (const name of ['Pause', 'Send again', 'New secret', 'Delete']) {
      expect(within(row()).getByRole('button', { name })).toHaveProperty('disabled', true)
    }
    expect(screen.getByRole('button', { name: 'Add endpoint' })).toHaveProperty('disabled', false)
  })

  it('holds the register button while a registration is in flight', async () => {
    globalThis.fetch = vi.fn(() => new Promise<Response>(() => {})) as never
    render(<WebhookEndpoints endpoints={[endpoint()]} kinds={KINDS} mayChange />)

    await userEvent.type(screen.getByLabelText('URL'), 'https://b.test/hook')
    await userEvent.click(screen.getByRole('checkbox', { name: /Changes to an account/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Add endpoint' }))

    expect(screen.getByRole('button', { name: 'Add endpoint' })).toHaveProperty('disabled', true)
    expect(within(row()).getByRole('button', { name: 'Pause' })).toHaveProperty('disabled', false)
  })
})

describe('WebhookEndpoints on the way back from proving who is acting', () => {
  it('registers the endpoint as filled in', () =>
    afterProving(
      async (sent) => {
        returningFrom(
          'webhooks:register',
          { state: { url: 'https://hooks.test/in', kinds: ['account_changed'] }, version: null },
          '/webhooks'
        )
        render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

        expect(await (await sent('POST', '/v0/notifications/endpoints/')).json()).toEqual({
          url: 'https://hooks.test/in',
          kinds: [{ kind: 'account_changed' }],
        })
      },
      { id: 'e9', secret: 's3cret' }
    ))

  it('pauses or resumes the endpoint it was asked for', () =>
    afterProving(async (sent) => {
      returningFrom('webhooks:toggle', { id: 'e1', is_active: false }, '/webhooks')
      render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

      expect(await (await sent('PATCH', '/v0/notifications/endpoints/e1/')).json()).toEqual({ is_active: false })
    }))

  it('makes a new secret for the endpoint it was asked for, and shows it', () =>
    afterProving(
      async (sent) => {
        returningFrom('webhooks:rotate-secret', 'e1', '/webhooks')
        render(<WebhookEndpoints endpoints={[]} kinds={KINDS} mayChange />)

        await sent('POST', '/v0/notifications/endpoints/e1/rotate-secret/')
        await userEvent.click(await screen.findByRole('button', { name: 'Show' }))
        expect(await screen.findByText('s3cret')).toBeTruthy()
      },
      { id: 'e1', secret: 's3cret' }
    ))
})
