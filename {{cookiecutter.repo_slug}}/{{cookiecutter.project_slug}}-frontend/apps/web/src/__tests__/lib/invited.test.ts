import { awaitedCode, invitedAs } from '@/lib/invited'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const config = vi.hoisted(() => ({ CONFIG: { DOMAIN: 'test-project.test', INVITATIONS: { ENABLED: true } } }))
vi.mock('@/config/public', () => config)
const carriedInvitation = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ carriedInvitation }) }))
const sent = vi.hoisted(() => ({ cookie: undefined as string | undefined }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'test-project.test', ...(sent.cookie && { cookie: sent.cookie }) }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  config.CONFIG.INVITATIONS.ENABLED = true
  sent.cookie = undefined
})

describe('invitedAs', () => {
  it('names the address an invitation needs and who sent it', async () => {
    carriedInvitation.mockResolvedValue({ data: { carried: true, email: 'new@x.test', invited_by: 'Boss' } })

    expect(await invitedAs()).toEqual({ email: 'new@x.test', invited_by: 'Boss' })
  })

  it.each([{ data: { carried: true, email: null, invited_by: null } }, { data: undefined }])(
    'is nothing when no address is needed',
    async (answer) => {
      carriedInvitation.mockResolvedValue(answer)

      expect(await invitedAs()).toBeUndefined()
    }
  )

  it('asks nothing while invitations are off', async () => {
    config.CONFIG.INVITATIONS.ENABLED = false

    expect(await invitedAs()).toBeUndefined()
    expect(carriedInvitation).not.toHaveBeenCalled()
  })
})

describe('awaitedCode', () => {
  it('asks as the visitor, even with invitations off, whose code they wait for', async () => {
    config.CONFIG.INVITATIONS.ENABLED = false
    sent.cookie = 'sessionid=abc'
    const awaited = { email: 'new@x.test', invited_by: null }
    const fetched = vi.fn<typeof fetch>(async () => Response.json({ status: 200, data: awaited }))
    vi.stubGlobal('fetch', fetched)

    expect(await awaitedCode()).toEqual(awaited)

    const [asked, init] = fetched.mock.calls[0]
    const url = new URL(asked instanceof Request ? asked.url : asked)
    expect([url.host, url.pathname]).toEqual(['auth.test-project.test', '/v0/browser/auth/email/verify'])
    expect(new Headers(init?.headers).get('cookie')).toContain('sessionid=abc')
  })

  it('is nothing for anybody else', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ status: 400, errors: [] }, { status: 400 }))

    expect(await awaitedCode()).toBeUndefined()
  })
})
