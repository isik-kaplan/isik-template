import {
  applicationsAreOn,
  mayChangeGroups,
  mayChangeNoticePolicies,
  mayChangeSiteSettings,
{%- if cookiecutter.webhooks != "excluded" %}
  mayChangeWebhooks,
{%- endif %}
  mayDeletePeople,
  mayDeletePerson,
  mayEnterAdmin,
{%- if cookiecutter.data_export != "excluded" %}
  mayExportFor,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  mayExportPeople,
{%- endif %}
  mayForceOneOffNotices,
{%- if cookiecutter.impersonation != "excluded" %}
  mayImpersonate,
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
  mayManageAttachments,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  mayManageDocuments,
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
  mayRemovePhoto,
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
  mayRetryStoreEvents,
{%- endif %}
  mayReviewApplications,
  mayRunScheduledTasks,
{%- if cookiecutter.__attachments != "excluded" %}
  maySeeAttachments,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
  maySeeDocuments,
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
  maySeeEveryWebhook,
{%- endif %}
  maySeeNoticePolicies,
  maySeeOneOffNotices,
  maySeePeople,
  maySeeScheduledTasks,
  maySeeSiteSettings,
{%- if cookiecutter.billing != "excluded" %}
  maySeeStoreEvents,
{%- endif %}
  maySeeTaskRuns,
{%- if cookiecutter.webhooks != "excluded" %}
  maySeeWebhooks,
{%- endif %}
  maySendOneOffNotices,
{%- if cookiecutter.webhooks != "excluded" %}
  mayTendWebhooks,
{%- endif %}
  mfaIsOn,
{%- if cookiecutter.webhooks != "excluded" %}
  webhooksAreOn,
{%- endif %}
} from '@/lib/access'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const CONFIG = vi.hoisted(() => ({
  WEBHOOKS: { ENABLED: true },
  BILLING: { ENABLED: true },
  MFA: { ENABLED: true },
{%- if cookiecutter.__attachments != "excluded" %}
  ATTACHMENTS: { ENABLED: true },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
  IMPERSONATION: { ENABLED: true },
{%- endif %}
}))
vi.mock('@/config/public', () => ({ CONFIG }))

function me(
  fields: { is_staff?: boolean; is_superuser?: boolean; permissions?: string[]; applications_on?: boolean } = {}
) {
  return {
    is_staff: false,
    is_superuser: false,
    permissions: [],
    applications_on: true,
    ...fields,
  } as unknown as Parameters<typeof maySeePeople>[0]
}

describe('access', () => {
  beforeEach(() => {
    CONFIG.WEBHOOKS.ENABLED = true
{%- if cookiecutter.__attachments != "excluded" %}
    CONFIG.ATTACHMENTS.ENABLED = true
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    CONFIG.IMPERSONATION.ENABLED = true
{%- endif %}
  })

  it('has applications only while the server says it lets apps in, for somebody it knows', () => {
    expect(applicationsAreOn(me())).toBe({{ "false" if cookiecutter.oauth_provider == "excluded" else "true" }})
    expect(applicationsAreOn(me({ applications_on: false }))).toBe(false)
    expect(applicationsAreOn(undefined)).toBe(false)
  })

  it.each([true, false])('asks for a second factor only while MFA is on: %s', (on) => {
    CONFIG.MFA.ENABLED = on

    expect(mfaIsOn()).toBe(on)
    CONFIG.MFA.ENABLED = true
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

  it('has superusers and holders of notifications:manage:notice_policy change who gets a notice, and staff only see it', () => {
    expect(mayChangeNoticePolicies(me({ is_superuser: true }))).toBe(true)
    expect(mayChangeNoticePolicies(me({ permissions: ['notifications:manage:notice_policy'] }))).toBe(true)
    expect(mayChangeNoticePolicies(me({ is_staff: true }))).toBe(false)
    expect(maySeeNoticePolicies(me({ is_staff: true }))).toBe(true)
    expect(maySeeNoticePolicies(me({ is_superuser: true }))).toBe(true)
    expect(maySeeNoticePolicies(me({ permissions: ['notifications:manage:notice_policy'] }))).toBe(true)
    expect(maySeeNoticePolicies(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('has superusers and holders send an announcement, others force one, and staff only see what was sent', () => {
    const [send, force] = ['notifications:send:one_off_notice', 'notifications:force:one_off_notice']
    expect(maySendOneOffNotices(me({ is_superuser: true }))).toBe(true)
    expect(maySendOneOffNotices(me({ permissions: [send] }))).toBe(true)
    expect(maySendOneOffNotices(me({ is_staff: true }))).toBe(false)
    expect(mayForceOneOffNotices(me({ is_superuser: true }))).toBe(true)
    expect(mayForceOneOffNotices(me({ permissions: [force] }))).toBe(true)
    expect(mayForceOneOffNotices(me({ is_staff: true, permissions: [send] }))).toBe(false)
    expect(maySeeOneOffNotices(me({ is_staff: true }))).toBe(true)
    expect(maySeeOneOffNotices(me({ permissions: [send] }))).toBe(true)
    expect(maySeeOneOffNotices(me({ permissions: ['users:manage:user'] }))).toBe(false)
    expect(mayEnterAdmin(me({ permissions: [send] }))).toBe(true)
  })

  it('has superusers and holders of scheduling:manage:scheduled_task run the tasks, and staff only see them', () => {
    expect(mayRunScheduledTasks(me({ is_superuser: true }))).toBe(true)
    expect(mayRunScheduledTasks(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(mayRunScheduledTasks(me({ is_staff: true }))).toBe(false)
    expect(maySeeScheduledTasks(me({ is_staff: true }))).toBe(true)
    expect(maySeeScheduledTasks(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(maySeeScheduledTasks(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

{%- if cookiecutter.__attachments != "excluded" %}

  it('has superusers and holders of attachments:manage:attachment change the attachments, and staff read them', () => {
    expect(mayManageAttachments(me({ is_superuser: true }))).toBe(true)
    expect(mayManageAttachments(me({ permissions: ['attachments:manage:attachment'] }))).toBe(true)
    expect(mayManageAttachments(me({ is_staff: true }))).toBe(false)
    expect(maySeeAttachments(me({ is_staff: true }))).toBe(true)
    expect(maySeeAttachments(me({ permissions: ['attachments:manage:attachment'] }))).toBe(true)
    expect(maySeeAttachments(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('shows and changes no attachment while attachments are off, whoever asks', () => {
    CONFIG.ATTACHMENTS.ENABLED = false

    expect(mayManageAttachments(me({ is_superuser: true }))).toBe(false)
    expect(maySeeAttachments(me({ is_superuser: true, is_staff: true }))).toBe(false)
    expect(mayEnterAdmin(me({ permissions: ['attachments:manage:attachment'] }))).toBe(false)
  })
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

  it('has superusers and holders of documents:manage:legal write the documents, and staff read them', () => {
    expect(mayManageDocuments(me({ is_superuser: true }))).toBe(true)
    expect(mayManageDocuments(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
    expect(mayManageDocuments(me({ is_staff: true }))).toBe(false)
    expect(maySeeDocuments(me({ is_staff: true }))).toBe(true)
    expect(maySeeDocuments(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
    expect(maySeeDocuments(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })
{%- endif %}

  it('has whoever may grant change the groups: superusers, and staff holding users:grant:rights', () => {
    expect(mayChangeGroups(me({ is_superuser: true }))).toBe(true)
    expect(mayChangeGroups(me({ is_staff: true, permissions: ['users:grant:rights'] }))).toBe(true)
    expect(mayChangeGroups(me({ is_staff: true }))).toBe(false)
    expect(mayChangeGroups(me({ permissions: ['users:grant:rights'] }))).toBe(false)
  })

  it('lets holders of users:delete:user delete somebody else, and a superuser only a superuser', () => {
    const deleter = { ...me({ permissions: ['users:delete:user'] }), id: 'u1' }
    const root = { ...me({ is_superuser: true }), id: 'u1' }
    const bob = { id: 'u2', is_superuser: false } as Parameters<typeof mayDeletePerson>[1]

    expect(mayDeletePerson(deleter, bob)).toBe(true)
    expect(mayDeletePerson({ ...me(), id: 'u1' }, bob)).toBe(false)
    expect(mayDeletePerson(deleter, { ...bob, id: 'u1' })).toBe(false)
    expect(mayDeletePerson(deleter, { ...bob, is_superuser: true })).toBe(false)
    expect(mayDeletePerson(root, { ...bob, is_superuser: true })).toBe(true)
  })
{%- if cookiecutter.data_export != "excluded" %}

  it('lets holders of users:export:user have the data of somebody else who can sign in prepared', () => {
    const exporter = { ...me({ permissions: ['users:export:user'] }), id: 'u1' }
    const root = { ...me({ is_superuser: true }), id: 'u1' }
    const bob = { id: 'u2', is_active: true } as Parameters<typeof mayExportFor>[1]

    expect(mayExportFor(exporter, bob)).toBe(true)
    expect(mayExportFor(root, bob)).toBe(true)
    expect(mayExportFor({ ...me({ permissions: ['users:manage:user'] }), id: 'u1' }, bob)).toBe(false)
    expect(mayExportFor(exporter, { ...bob, id: 'u1' })).toBe(false)
    expect(mayExportFor(root, { ...bob, is_active: false })).toBe(false)
  })
{%- endif %}

{%- if cookiecutter.profile_photo != "excluded" %}

  it("lets whoever manages people take down somebody else's photo, and a superuser's only a superuser", () => {
    const manager = { ...me({ permissions: ['users:manage:user'] }), id: 'u1' }
    const root = { ...me({ is_superuser: true }), id: 'u1' }
    const bob = { id: 'u2', is_superuser: false } as Parameters<typeof mayRemovePhoto>[1]

    expect(mayRemovePhoto(manager, bob)).toBe(true)
    expect(mayRemovePhoto({ ...me(), id: 'u1' }, bob)).toBe(false)
    expect(mayRemovePhoto(manager, { ...bob, id: 'u1' })).toBe(false)
    expect(mayRemovePhoto(manager, { ...bob, is_superuser: true })).toBe(false)
    expect(mayRemovePhoto(root, { ...bob, is_superuser: true })).toBe(true)
  })
{%- endif %}

  it('lets superusers and holders of users:delete:user delete accounts in bulk', () => {
    expect(mayDeletePeople(me({ permissions: ['users:delete:user'] }))).toBe(true)
    expect(mayDeletePeople(me({ is_superuser: true }))).toBe(true)
    expect(mayDeletePeople(me({ permissions: ['users:manage:user'] }))).toBe(false)
  })

  it('lets into the admin whoever has a part of it to see', () => {
    expect(mayEnterAdmin(me({ permissions: ['users:manage:user'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['users:manage:site_settings'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['scheduling:manage:scheduled_task'] }))).toBe(true)
    expect(mayEnterAdmin(me({ permissions: ['notifications:manage:notice_policy'] }))).toBe(true)
{%- if cookiecutter.legal_documents != "excluded" %}
    expect(mayEnterAdmin(me({ permissions: ['documents:manage:legal'] }))).toBe(true)
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    expect(mayEnterAdmin(me({ permissions: ['attachments:manage:attachment'] }))).toBe(true)
{%- endif %}
    expect(mayEnterAdmin(me({ is_superuser: true }))).toBe(true)
    expect(mayEnterAdmin(me())).toBe(false)
  })
{%- if cookiecutter.billing != "excluded" %}

  it('shows store events to holders of one permission and retries for holders of another, while billing is on', () => {
    const seeing = me({ permissions: ['billing:view:store_event'] })
    const retrying = me({ permissions: ['billing:retry:store_event'] })
    const superuser = me({ is_superuser: true })

    for (const asked of [seeing, superuser]) expect(maySeeStoreEvents(asked)).toBe(true)
    for (const asked of [retrying, me({ is_staff: true })]) expect(maySeeStoreEvents(asked)).toBe(false)
    for (const asked of [retrying, superuser]) expect(mayRetryStoreEvents(asked)).toBe(true)
    for (const asked of [seeing, me({ is_staff: true })]) expect(mayRetryStoreEvents(asked)).toBe(false)
    expect(mayEnterAdmin(seeing)).toBe(true)
    CONFIG.BILLING.ENABLED = false
    for (const asked of [seeing, superuser]) expect(maySeeStoreEvents(asked)).toBe(false)
    for (const asked of [retrying, superuser]) expect(mayRetryStoreEvents(asked)).toBe(false)
    CONFIG.BILLING.ENABLED = true
  })
{%- endif %}

{%- if cookiecutter.people_export != "excluded" %}
  it('has whoever holds users:export:people export them, as long as they see everybody', () => {
    const permissions = ['users:export:people']
    expect(mayExportPeople(me({ is_superuser: true, is_staff: true }))).toBe(true)
    expect(mayExportPeople(me({ is_staff: true, permissions }))).toBe(true)
    expect(mayExportPeople(me({ is_staff: true }))).toBe(false)
    expect(mayExportPeople(me({ permissions }))).toBe(false)
  })
{%- endif %}

  it('shows what ran to superusers and holders of tasks:view:task_run, and lets them in for it', () => {
    const seeing = me({ permissions: ['tasks:view:task_run'] })
    expect(maySeeTaskRuns(me({ is_superuser: true }))).toBe(true)
    expect(maySeeTaskRuns(seeing)).toBe(true)
    expect(maySeeTaskRuns(me({ is_staff: true }))).toBe(false)
    expect(mayEnterAdmin(seeing)).toBe(true)
  })

  it('has superusers review applications, while there are any', () => {
{%- if cookiecutter.oauth_provider != "excluded" %}
    expect(mayReviewApplications(me({ is_superuser: true }))).toBe(true)
{%- endif %}
    expect(mayReviewApplications(me({ is_staff: true }))).toBe(false)
    expect(mayReviewApplications(me({ is_superuser: true, applications_on: false }))).toBe(false)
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

  it('has nobody see or change webhooks while they are switched off, superusers included', () => {
    CONFIG.WEBHOOKS.ENABLED = false
    expect(webhooksAreOn()).toBe(false)
    expect(maySeeWebhooks(me({ is_superuser: true, is_staff: true }))).toBe(false)
    expect(mayChangeWebhooks(me({ is_superuser: true }))).toBe(false)
  })

  it('has the admin show the endpoints to whoever sees them, and their acts to whoever changes them', () => {
    expect(maySeeEveryWebhook(me({ is_staff: true }))).toBe(true)
    expect(maySeeEveryWebhook(me())).toBe(false)
    expect(mayTendWebhooks(me({ permissions: ['notifications:manage:webhook_endpoint'] }))).toBe(true)
    expect(mayTendWebhooks(me({ is_staff: true }))).toBe(false)
    expect(mayEnterAdmin(me({ permissions: ['notifications:manage:webhook_endpoint'] }))).toBe(true)
  })
{%- elif cookiecutter.webhooks == "users" %}

  it('has everybody see and change their own webhooks', () => {
    expect(maySeeWebhooks(me())).toBe(true)
    expect(mayChangeWebhooks(me())).toBe(true)
  })

  it('has nobody see or change webhooks while they are switched off', () => {
    CONFIG.WEBHOOKS.ENABLED = false
    expect(webhooksAreOn()).toBe(false)
    expect(maySeeWebhooks(me())).toBe(false)
    expect(mayChangeWebhooks(me())).toBe(false)
    expect(maySeeEveryWebhook(me({ is_staff: true }))).toBe(false)
    expect(mayTendWebhooks(me({ is_superuser: true }))).toBe(false)
  })

  it("has staff see everybody's endpoints in the admin, and superusers alone act on them", () => {
    expect(maySeeEveryWebhook(me({ is_staff: true }))).toBe(true)
    expect(maySeeEveryWebhook(me())).toBe(false)
    expect(mayTendWebhooks(me({ is_superuser: true }))).toBe(true)
    expect(mayTendWebhooks(me({ is_staff: true }))).toBe(false)
  })
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}

  it('lets holders of the permission sign in as an active person, never themselves or a superuser', () => {
    const support = { ...me({ permissions: ['users:impersonate:user'] }), id: 'u1' } as Parameters<
      typeof mayImpersonate
    >[0]
    const bob = { id: 'u2', is_active: true, is_superuser: false } as Parameters<typeof mayImpersonate>[1]

    expect(mayImpersonate(support, bob)).toBe(true)
    expect(mayImpersonate(me(), bob)).toBe(false)
    expect(mayImpersonate(support, { ...bob, id: 'u1' })).toBe(false)
    expect(mayImpersonate(support, { ...bob, is_active: false })).toBe(false)
    expect(mayImpersonate(support, { ...bob, is_superuser: true })).toBe(false)
    CONFIG.IMPERSONATION.ENABLED = false
    expect(mayImpersonate(support, bob)).toBe(false)
  })
{%- endif %}
})
