import AdminHomePage from '@/app/admin/page'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.fn()
vi.mock('next/navigation', () => ({
  redirect: (to: string) => redirect(to),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/config/public', () => ({
  CONFIG: {
{%- if cookiecutter.__attachments != "excluded" %}
    ATTACHMENTS: { ENABLED: true },
{%- endif %}
    LEGAL_DOCUMENTS: { ENABLED: true },
    OAUTH_PROVIDER: { MODE: 'approval' },
    PERSONAL_ACCESS_TOKENS: { ENABLED: true },
{%- if cookiecutter.invitations != "excluded" %}
    INVITATIONS: { ENABLED: true },
{%- endif %}
    IMPERSONATION: { ENABLED: true },
    WEBHOOKS: { ENABLED: true },
  },
}))
const me = vi.fn()
vi.mock('@/lib/serverApi', () => ({ serverApi: async () => ({ me }) }))

describe('AdminHomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    [
      'the people, for whoever reads them',
      { is_staff: false, is_superuser: false, permissions: ['users:manage:user'] },
      '/people',
    ],
    [
      'the first part a superuser who reads nobody sees',
      { is_staff: false, is_superuser: true, permissions: [] },
      '{% if cookiecutter.invitations != "excluded" %}/invitations{% elif cookiecutter.impersonation != "excluded" %}/support-sessions{% else %}/features{% endif %}',
    ],
  ])('opens on %s', async (_case, data, to) => {
    me.mockResolvedValue({ data })

    await AdminHomePage()

    expect(redirect).toHaveBeenCalledWith(to)
  })

  it.each([
    ['nobody asking', undefined],
    ['somebody with no part of it to see', { is_staff: false, is_superuser: false, permissions: [] }],
  ])('is not found for %s', async (_case, data) => {
    me.mockResolvedValue({ data })

    await expect(AdminHomePage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(redirect).not.toHaveBeenCalled()
  })
})
