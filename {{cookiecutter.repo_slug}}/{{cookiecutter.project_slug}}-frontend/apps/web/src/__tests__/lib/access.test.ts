import {
  applicationsAreOn,
  mayChangeGroups,
  mayChangeSiteSettings,
{%- if cookiecutter.webhooks != "none" %}
  mayChangeWebhooks,
{%- endif %}
  mayEnterAdmin,
  mayManageDocuments,
  mayReviewApplications,
  mayRunScheduledTasks,
  maySeeDocuments,
  maySeePeople,
  maySeeScheduledTasks,
  maySeeSiteSettings,
{%- if cookiecutter.webhooks != "none" %}
  maySeeWebhooks,
{%- endif %}
} from '@/lib/access'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({ OAUTH_PROVIDER: { MODE: 'approval' } }))
vi.mock('@/config/public', () => ({ CONFIG }))

function me(fields: { is_staff?: boolean; is_superuser?: boolean; permissions?: string[] } = {}) {
  return { is_staff: false, is_superuser: false, permissions: [], ...fields } as unknown as Parameters<
    typeof maySeePeople
  >[0]
}

describe('access', () => {
  beforeEach(() => {
    CONFIG.OAUTH_PROVIDER.MODE = 'approval'
  })

  it.each([
    ['off', false],
    ['approval', true],
    ['auto', true],
  ])('has applications while the provider is %s: %s', (mode, on) => {
    CONFIG.OAUTH_PROVIDER.MODE = mode

    expect(applicationsAreOn()).toBe(on)
  })

  it('shows people to staff and to whoever may manage them, and to nobody else', () => {
    expect(maySeePeople(me({ is_staff: true }))).toBe(true)
    expect(maySeePeople(me({ permissions: ['users:manage:user'] }))).toBe(true)
    expect(maySeePeople(me({ permissions: ['users:grant:rights'] }))).toBe(false)
    expect(maySeePeople(me())).toBe(false)
  })

  it('has superusers and holders of users:manage:site_settings change the site settings, and staff only see them', () => {
    expect(mayChangeSiteSettings(me({ is_superuser: true }))).toBe(true)
    expect(mayChangeSiteSettings(me({ permissions: ['users:manage:site_settings'] }))).toBe(true)
    expect(mayChangeSiteSettings(me({ is_staff: true }))).toBe(false)
    expect(maySeeSiteSettings(me({ is_staff: true }))).toBe(true)
    expect(maySeeSiteSettings(me({ permissions: ['users:manage:site_settings'] }))).toBe(true)
    expect(maySeeSiteSettings(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('has superusers and holders of scheduling:manage:scheduled_task run the tasks, and staff only see them', () => {
    expect(mayRunScheduledTasks(me({ is_superuser: true }))).toBe(true)
    expect(mayRunScheduledTasks(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(mayRunScheduledTasks(me({ is_staff: true }))).toBe(false)
    expect(maySeeScheduledTasks(me({ is_staff: true }))).toBe(true)
    expect(maySeeScheduledTasks(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(maySeeScheduledTasks(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('has superusers and holders of documents:manage:legal write the documents, and staff read them', () => {
    expect(mayManageDocuments(me({ is_superuser: true }))).toBe(true)
    expect(mayManageDocuments(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
    expect(mayManageDocuments(me({ is_staff: true }))).toBe(false)
    expect(maySeeDocuments(me({ is_staff: true }))).toBe(true)
    expect(maySeeDocuments(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
    expect(maySeeDocuments(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('has whoever may grant change the groups: superusers, and staff holding users:grant:rights', () => {
    expect(mayChangeGroups(me({ is_superuser: true }))).toBe(true)
    expect(mayChangeGroups(me({ is_staff: true, permissions: ['users:grant:rights'] }))).toBe(true)
    expect(mayChangeGroups(me({ is_staff: true }))).toBe(false)
    expect(mayChangeGroups(me({ permissions: ['users:grant:rights'] }))).toBe(false)
  })

  it('lets into the admin whoever has a part of it to see', () => {
    expect(mayEnterAdmin(me({ permissions: ['users:manage:user'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['users:manage:site_settings'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
    expect(mayEnterAdmin(me({ is_superuser: true }))).toBe(true)
    expect(mayEnterAdmin(me())).toBe(false)
  })

  it('has superusers review applications, while there are any', () => {
    expect(mayReviewApplications(me({ is_superuser: true }))).toBe(true)
    expect(mayReviewApplications(me({ is_staff: true }))).toBe(false)
    CONFIG.OAUTH_PROVIDER.MODE = 'off'
    expect(mayReviewApplications(me({ is_superuser: true }))).toBe(false)
  })
{%- if cookiecutter.webhooks == "staff" %}

  it("has superusers and holders of the permission change the webhooks, which are the whole deployment's", () => {
    expect(mayChangeWebhooks(me({ is_superuser: true }))).toBe(true)
    expect(mayChangeWebhooks(me({ permissions: ['notifications:manage:webhook_endpoint'] }))).toBe(true)
    expect(mayChangeWebhooks(me({ is_staff: true }))).toBe(false)
  })

  it('has staff see the webhooks without changing them', () => {
    expect(maySeeWebhooks(me({ is_staff: true }))).toBe(true)
    expect(maySeeWebhooks(me({ permissions: ['notifications:manage:webhook_endpoint'] }))).toBe(true)
    expect(maySeeWebhooks(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })
{%- elif cookiecutter.webhooks == "users" %}

  it('has everybody see and change their own webhooks', () => {
    expect(maySeeWebhooks(me())).toBe(true)
    expect(mayChangeWebhooks(me())).toBe(true)
  })
{%- endif %}
})
