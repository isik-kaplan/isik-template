import { Api } from '../client'
import { GATED_OPERATIONS, isGated } from '../gated'
import { idempotencyKey, ifMatch } from '@isikk/core'
import { describe, expect, it, vi } from 'vitest'

const WRITE = { ...ifMatch('"3"'), ...idempotencyKey('the-key') }
const ok = () => vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))

describe('isGated', () => {
  it('gates the whole of an operation listed without fields, and nothing unlisted', () => {
    expect(GATED_OPERATIONS['PATCH /v0/users/{id}/']).toBeNull()
    expect(isGated('PATCH /v0/users/{id}/', null)).toBe(true)
    expect(isGated('GET /v0/users/me/', null)).toBe(false)
    // A name every object has is no operation.
    expect(isGated('constructor', null)).toBe(false)
  })

  it('gates an operation listed with fields only when its body names one of them', () => {
    const operation = 'PATCH /v0/oauth-applications/{id}/'
    expect(GATED_OPERATIONS[operation]).toEqual(['redirect_uris', 'requested_scopes'])
    expect(isGated(operation, { redirect_uris: 'https://x.test/cb' })).toBe(true)
    expect(isGated(operation, { requested_scopes: [] })).toBe(true)
    expect(isGated(operation, { name: 'Renamed' })).toBe(false)
    expect(isGated(operation, null)).toBe(false)
    expect(isGated(operation, 'redirect_uris')).toBe(false)
  })
})

describe('an Api with a gate', () => {
  it('asks the gate before a gated request, by its operation, and sends it once allowed', async () => {
    const baseFetch = ok()
    const gate = vi.fn()
    await new Api('https://api.example.test', { baseFetch, gate }).updateUser('u1', { is_active: false }, WRITE)

    expect(gate).toHaveBeenCalledWith('PATCH /v0/users/{id}/')
    expect(baseFetch).toHaveBeenCalledOnce()
  })

  it('sends nothing the gate refuses', async () => {
    const baseFetch = ok()
    const gate = vi.fn(() => {
      throw new Error('refused')
    })
    const api = new Api('https://api.example.test', { baseFetch, gate })

    await expect(api.updateUser('u1', { is_active: false }, WRITE)).rejects.toThrow('refused')
    expect(baseFetch).not.toHaveBeenCalled()
  })

  it('leaves every other request alone, and asks nothing without a gate', async () => {
    const gate = vi.fn()
    await new Api('https://api.example.test', { baseFetch: ok(), gate }).me()
    expect(gate).not.toHaveBeenCalled()

    const baseFetch = ok()
    await new Api('https://api.example.test', { baseFetch }).updateUser('u1', { is_active: false }, WRITE)
    expect(baseFetch).toHaveBeenCalledOnce()
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('reads the body of an operation gated by its fields, and gates it only when one is sent', async () => {
    const gate = vi.fn()
    const api = new Api('https://api.example.test', { baseFetch: ok(), gate })

    await api.updateOAuthApplication(1, { name: 'Renamed' }, WRITE)
    expect(gate).not.toHaveBeenCalled()
    await api.updateOAuthApplication(1, { redirect_uris: ['https://x.test/cb'] }, WRITE)
    expect(gate).toHaveBeenCalledWith('PATCH /v0/oauth-applications/{id}/')
  })
{%- endif %}
})
