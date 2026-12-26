import StoragePage, { generateMetadata } from '@/app/docs/storage/page'
{%- if cookiecutter.legal_documents != "excluded" %}
import { legalDocuments } from '@/lib/legalDocumentList'
{%- endif %}

import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

{% if cookiecutter.offline != "excluded" -%}
const session = vi.hoisted(() => ({ current: null as { user: { offline_days?: number } } | null }))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en', getSession: async () => session.current }))
{%- else -%}
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))
{%- endif %}
const host = vi.hoisted(() => ({ current: 'example.test' }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: host.current }) }))
const age = vi.hoisted(() => ({ minimum: null as number | null }))
vi.mock('@/lib/signupOpen', () => ({ minimumAge: async () => age.minimum }))
const CONFIG = vi.hoisted(() => ({
  DOMAIN: 'example.test',
  ANALYTICS: { TOOL: 'none', SITE: '', HOST: '' },
  IMPERSONATION: { ENABLED: false },
{%- if cookiecutter.legal_documents != "excluded" %}
  LEGAL_DOCUMENTS: { ENABLED: true },
{%- endif %}
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/docs/storage' }))
vi.mock('@/config/public', () => ({ CONFIG }))

afterEach(() => {
  host.current = 'example.test'
  CONFIG.ANALYTICS = { TOOL: 'none', SITE: '', HOST: '' }
  CONFIG.IMPERSONATION.ENABLED = false
  vi.unstubAllEnvs()
})

const shown = () => screen.queryAllByRole('rowheader').map((header) => header.textContent)
const services = () => screen.queryAllByRole('term').map((term) => term.textContent)

describe('StoragePage', () => {
  it('lists what the site stores under its own heading, and no service while none is on', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    render(await StoragePage())

    expect(screen.getByRole('heading', { level: 1, name: 'Cookies and Storage' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Cookies and Storage' })).toBeTruthy()
    expect(shown()).not.toContain('impersonating')
    expect(shown()).not.toContain('too-young')
    expect(services()).toEqual([])
  })

  it('adds what this deployment turned on', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/1')
    CONFIG.ANALYTICS = { TOOL: 'google', SITE: 'G-AB12', HOST: '' }
    CONFIG.IMPERSONATION.ENABLED = true
    render(await StoragePage())

    expect(services()).toEqual(['Sentry', 'Google Analytics'])
    expect(shown()).toContain('_ga_AB12')
{%- if cookiecutter.impersonation != "excluded" %}
    expect(shown()).toContain('impersonating')
{%- endif %}
  })

  it("lists no analytics on the admin's host, where none runs", async () => {
    host.current = 'admin.example.test'
    CONFIG.ANALYTICS = { TOOL: 'google', SITE: 'G-AB12', HOST: '' }
    render(await StoragePage())

    expect(services()).toEqual([])
    expect(shown()).not.toContain('_ga')
  })

{%- if cookiecutter.offline != "excluded" %}
  it('lists what working offline stores to whoever may keep it', async () => {
    session.current = { user: {} }
    const { unmount } = render(await StoragePage())
    expect(shown()).not.toContain('offline-copy')
    unmount()
    session.current = { user: { offline_days: 30 } }
    render(await StoragePage())
    session.current = null
    expect(shown()).toEqual(expect.arrayContaining(['offline-copy', 'sync-<account>', 'offline-page']))
  })

{%- endif %}
  it('says what is kept of somebody too young while an age is asked', async () => {
    age.minimum = 13
    render(await StoragePage())
    age.minimum = null

    expect(shown()).toContain('too-young')
    expect(screen.getByRole('row', { name: /^too-young/ }).textContent).toContain('is never sent to us.')
  })

{%- if cookiecutter.legal_documents != "excluded" %}

  it('links the documents along its top, and has no bar with none to link', async () => {
    const { unmount } = render(await StoragePage())
    expect(screen.getByRole('navigation', { name: 'Legal documents' }).querySelectorAll('a')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /On this page/ })).toBeNull()
    unmount()

    vi.mocked(legalDocuments).mockResolvedValueOnce([])
    render(await StoragePage())
    expect(screen.queryByRole('navigation')).toBeNull()
  })
{%- endif %}

  it('is titled for the browser tab', async () => {
    expect(await generateMetadata()).toEqual({ title: 'Cookies and Storage' })
  })
})
