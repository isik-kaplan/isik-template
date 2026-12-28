import WebhooksPage from '@/app/webhooks/page'

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ WEBHOOKS: { ENABLED: true } }))
vi.mock('@/config/public', () => ({ CONFIG }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/app/PageTitle', () => ({
  PageTitle: ({
    description,
    back,
    children,
  }: {
    description?: React.ReactNode
    back?: { href: string; label: string }
    children: React.ReactNode
  }) => (
    <header>
      <h1>{children}</h1>
      <p data-testid="description">{description}</p>
      {back && <a href={back.href}>{back.label}</a>}
    </header>
  ),
}))
vi.mock('@/components/app-webhooks/WebhookEndpoints', () => ({
  WebhookEndpoints: ({
    endpoints,
    kinds,
    versions,
    mayChange,
  }: {
    endpoints: { url: string }[]
    kinds: { kind: string }[]
    versions?: { current: number }
    mayChange: boolean
  }) => (
    <p>
      endpoints {endpoints.length}:{endpoints.map((endpoint) => endpoint.url).join(',')} kinds {kinds.length}:
      {kinds.map((kind) => kind.kind).join(',')} at {versions?.current} {mayChange ? 'changing' : 'reading'}
    </p>
  ),
}))
const me = vi.fn()
const notificationEndpoints = vi.fn()
const notificationKinds = vi.fn()
const notificationEndpointVersions = vi.fn()
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({ me, notificationEndpoints, notificationKinds, notificationEndpointVersions }),
}))

function asked(fields: { is_staff?: boolean; permissions?: string[] } = {}) {
  me.mockResolvedValue({ data: { is_staff: false, is_superuser: false, permissions: [], ...fields } })
}

describe('WebhooksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    CONFIG.WEBHOOKS.ENABLED = true
    notificationEndpoints.mockResolvedValue({ data: { results: [{ url: 'https://a.test/hook' }] } })
    notificationKinds.mockResolvedValue({ data: [{ kind: 'account_changed' }] })
    notificationEndpointVersions.mockResolvedValue({ data: { current: 2 } })
  })

  it('lists the endpoints and the kinds they may be sent, under a title that says what they are', async () => {
    asked({ is_staff: true, permissions: ['notifications:manage:webhook_endpoint'] })

    render(await WebhooksPage())

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Webhooks')
    expect(screen.getByText("Addresses notifications are POSTed to, signed with each one's secret.")).toBeTruthy()
    // The way back is the profile's sidebar around it.
    expect(screen.queryByRole('link', { name: 'Back to home' })).toBeNull()
    expect(screen.getByText('endpoints 1:https://a.test/hook kinds 1:account_changed at 2 changing')).toBeTruthy()
  })

  it('lists nothing when the backend answered with nothing', async () => {
    asked({ is_staff: true, permissions: ['notifications:manage:webhook_endpoint'] })
    notificationEndpoints.mockResolvedValue({ data: undefined })
    notificationKinds.mockResolvedValue({ data: undefined })

    render(await WebhooksPage())

    expect(screen.getByText('endpoints 0: kinds 0: at 2 changing')).toBeTruthy()
  })

  it('is not found, even for a superuser, while webhooks are switched off', async () => {
    CONFIG.WEBHOOKS.ENABLED = false
    me.mockResolvedValue({ data: { is_staff: true, is_superuser: true, permissions: [] } })

    await expect(WebhooksPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notificationEndpoints).not.toHaveBeenCalled()
  })

  it('is not found for somebody the backend could not name', async () => {
    me.mockResolvedValue({ data: undefined })

    await expect(WebhooksPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notificationEndpoints).not.toHaveBeenCalled()
  })
{%- if cookiecutter.webhooks == "staff" %}

  it("is not found for anybody but staff, since the endpoints are the whole deployment's", async () => {
    asked()

    await expect(WebhooksPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notificationEndpoints).not.toHaveBeenCalled()
  })

  it('shows staff without the permission the endpoints, to read only', async () => {
    asked({ is_staff: true })

    render(await WebhooksPage())

    expect(screen.getByText('endpoints 1:https://a.test/hook kinds 1:account_changed at 2 reading')).toBeTruthy()
  })
{%- else %}

  it("is anybody's, for their own endpoints", async () => {
    asked()

    render(await WebhooksPage())

    expect(screen.getByText('endpoints 1:https://a.test/hook kinds 1:account_changed at 2 changing')).toBeTruthy()
  })
{%- endif %}
})
