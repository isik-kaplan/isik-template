import { isAdminPath } from '@/lib/adminPaths'
import { adminSections } from '@/lib/adminSections'

import { describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({
  ATTACHMENTS: { ENABLED: true },
  LEGAL_DOCUMENTS: { ENABLED: true },
  PERSONAL_ACCESS_TOKENS: { ENABLED: true },
{%- if cookiecutter.invitations != "excluded" %}
  INVITATIONS: { ENABLED: true },
{%- endif %}
  IMPERSONATION: { ENABLED: true },
  WEBHOOKS: { ENABLED: true },
  BILLING: { ENABLED: true },
}))
vi.mock('@/config/public', () => ({ CONFIG }))

type Me = Parameters<typeof adminSections>[0]
const me = (fields: Partial<Record<'is_staff' | 'is_superuser', boolean>> & { permissions?: string[] } = {}) =>
  ({ is_staff: false, is_superuser: false, permissions: [], applications_on: true, ...fields }) as unknown as Me
const hrefs = (asked: Me) => adminSections(asked).map((section) => section.href)

describe('adminSections', () => {
  it('lists every part for a staff superuser, in order', () => {
    expect(hrefs(me({ is_staff: true, is_superuser: true }))).toEqual([
      '/people',
      '/groups',
      '/labels',
{%- if cookiecutter.invitations != "excluded" %}
      '/invitations',
      '/join-links',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
      '/support-sessions',
{%- endif %}
      '/features',
{%- if cookiecutter.oauth_provider != "excluded" %}
      '/app-approvals',
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
      '/tokens',
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
      '/documents',
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
      '/attachments',
      '/libraries',
{%- endif %}
      '/notifications',
      '/announcements',
      '/scheduled-tasks',
      '/task-runs',
      '/tasks',
{%- if cookiecutter.webhooks != "excluded" %}
      '/webhooks',
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
      '/store-events',
{%- endif %}
      '/email-domains',
      '/settings',
    ])
  })

  it('keeps each group in one run, so every title shows once', () => {
    const groups = adminSections(me({ is_staff: true, is_superuser: true })).map((section) => section.group)
    expect(groups.filter((group, at) => group !== groups[at - 1])).toEqual(['people', 'access', 'content', 'system'])
  })

{%- if cookiecutter.invitations != "excluded" %}

  it('lists the invitations and the join links for whoever may issue each, and neither while they are off', () => {
    expect(hrefs(me({ permissions: ['invitations:issue:invitation'] }))).toEqual(['/invitations'])
    expect(hrefs(me({ permissions: ['invitations:issue:public_invitation'] }))).toEqual(['/join-links'])
    CONFIG.INVITATIONS.ENABLED = false
    try {
      expect(hrefs(me({ is_staff: true, is_superuser: true }))).not.toContain('/invitations')
      expect(hrefs(me({ is_staff: true, is_superuser: true }))).not.toContain('/join-links')
    } finally {
      CONFIG.INVITATIONS.ENABLED = true
    }
  })
{%- endif %}

  it('lists the announcements for whoever may send one', () => {
    expect(hrefs(me({ permissions: ['notifications:send:one_off_notice'] }))).toEqual(['/announcements'])
  })

  it('lists the features for whoever may grant them, and nothing else of the staff pages', () => {
    expect(hrefs(me({ permissions: ['features:grant:feature'] }))).toEqual(['/features'])
  })

{%- if cookiecutter.__attachments != "excluded" %}

  it('lists the attachments and their libraries for whoever may change them', () => {
    expect(hrefs(me({ permissions: ['attachments:manage:attachment'] }))).toEqual(['/attachments', '/libraries'])
  })

  it('lists no attachments or libraries while they are switched off', () => {
    CONFIG.ATTACHMENTS.ENABLED = false

    const staff = hrefs(me({ is_staff: true, is_superuser: true }))
    expect(staff).not.toContain('/attachments')
    expect(staff).not.toContain('/libraries')
    CONFIG.ATTACHMENTS.ENABLED = true
  })
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

  it('lists the legal documents for whoever may write them', () => {
    expect(hrefs(me({ permissions: ['documents:manage:legal'] }))).toEqual(['/documents'])
  })

  it('lists no legal documents while they are switched off, but still the files', () => {
    CONFIG.LEGAL_DOCUMENTS.ENABLED = false

    const staff = hrefs(me({ is_staff: true }))
    expect(staff).not.toContain('/documents')
    expect(staff).toContain('/attachments')
    CONFIG.LEGAL_DOCUMENTS.ENABLED = true
  })
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it("lists the people, groups and labels, and everybody's tokens, for whoever only manages people", () => {
    expect(hrefs(me({ permissions: ['users:manage:user'] }))).toEqual(['/people', '/groups', '/labels', '/tokens'])
{%- else %}

  it('lists the people, groups and labels alone for whoever only manages people', () => {
    expect(hrefs(me({ permissions: ['users:manage:user'] }))).toEqual(['/people', '/groups', '/labels'])
{%- endif %}
  })

  it('lists nothing for somebody with no part of it', () => {
    expect(hrefs(me())).toEqual([])
  })
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.impersonation != "excluded" %}

  it('lists no tokens and no support sessions while they are switched off', () => {
    CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED = false
    CONFIG.IMPERSONATION.ENABLED = false

    const staff = hrefs(me({ is_staff: true }))
    expect(staff).not.toContain('/tokens')
    expect(staff).not.toContain('/support-sessions')
    CONFIG.PERSONAL_ACCESS_TOKENS.ENABLED = true
    CONFIG.IMPERSONATION.ENABLED = true
  })
{%- endif %}

{%- if cookiecutter.webhooks != "excluded" %}

  it('lists no webhooks while they are switched off', () => {
    CONFIG.WEBHOOKS.ENABLED = false

    expect(hrefs(me({ is_staff: true, is_superuser: true }))).not.toContain('/webhooks')
    CONFIG.WEBHOOKS.ENABLED = true
  })
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}

  it('lists the store events for whoever may see them, staff alone left out, and to nobody while billing is off', () => {
    const superuser = me({ is_staff: true, is_superuser: true })
    expect(hrefs(me({ permissions: ['billing:view:store_event'] }))).toEqual(['/store-events'])
    expect(hrefs(me({ is_staff: true }))).not.toContain('/store-events')
    CONFIG.BILLING.ENABLED = false

    expect(hrefs(superuser)).not.toContain('/store-events')
    CONFIG.BILLING.ENABLED = true
  })
{%- endif %}

  it('lists only paths the proxy serves as the admin, so a new section reaches its page', () => {
    const everything = adminSections(me({ is_staff: true, is_superuser: true }))

    expect(everything.length).toBeGreaterThan(0)
    for (const { href } of everything) expect(isAdminPath(href)).toBe(true)
  })
})
