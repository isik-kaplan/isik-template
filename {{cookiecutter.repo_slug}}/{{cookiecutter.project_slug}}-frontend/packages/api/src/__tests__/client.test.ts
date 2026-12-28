import { Api{% if cookiecutter.data_export != "excluded" %}, dataExportPath{% endif %} } from '../client'
import { test } from '@fast-check/vitest'
import { idempotencyKey, ifMatch } from '@isikk/core'
import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

const READ = ifMatch('"3"')
const KEY = idempotencyKey('the-key')['Idempotency-Key']
const WRITE = { ...READ, ...idempotencyKey('the-key') }

{%- if cookiecutter.invitations != "excluded" %}

// An invitation carrying nothing, as the form sends it.
const INVITE = { email: 'new@example.test', strict_to_email: true, grants_is_staff: false, grants_is_superuser: false }
{%- endif %}

describe('Api', () => {
  it('sends credentials and reads the CSRF token from the browser cookie', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    document.cookie = 'csrftoken=browser-token'
    const api = new Api('https://api.example.test', { baseFetch })
    await api.me()
    const [, init] = baseFetch.mock.calls[0]
    const headers = new Headers(init?.headers)
    expect(headers.get('X-CSRFToken')).toBe('browser-token')
    expect(init?.credentials).toBe('include')
  })

  test.prop([fc.stringMatching(/^[A-Za-z0-9]+$/)])(
    'forwards a server-side cookie header verbatim instead of reading document.cookie',
    async (token) => {
      const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
      const api = new Api('https://api.example.test', {
        baseFetch,
        cookieHeader: `csrftoken=${token}`,
      })
      await api.me()
      const [, init] = baseFetch.mock.calls[0]
      const headers = new Headers(init?.headers)
      expect(headers.get('X-CSRFToken')).toBe(token)
      expect(headers.get('Cookie')).toBe(`csrftoken=${token}`)
    }
  )

{%- if cookiecutter.legal_documents != "excluded" %}

  it('asks what is left to agree to, and agrees, in the language given or as the browser asks', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('[]', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.documentsToAgree()
    await api.documentsToAgree('tr')
    await api.agreeToDocuments(['t1', 't2'], KEY, 'tr')

    const sent = await Promise.all(
      baseFetch.mock.calls.map(async ([input]) => {
        const { url, method, headers } = input as Request
        const body = await (input as Request).text()
        return { url, method, language: headers.get('Accept-Language'), key: headers.get('Idempotency-Key'), body }
      })
    )
    const url = 'https://api.example.test/v0/document-agreements/'
    expect(sent).toEqual([
      { url, method: 'GET', language: null, key: null, body: '' },
      { url, method: 'GET', language: 'tr', key: null, body: '' },
      { url, method: 'POST', language: 'tr', key: 'the-key', body: '{"texts":["t1","t2"]}' },
    ])
  })
{%- endif %}

  it.each([
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['oauthApplications', (api: Api) => api.oauthApplications(), 'GET', '/v0/oauth-applications/'],
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    [
      'publishedDocumentVersion',
      (api: Api) => api.publishedDocumentVersion('terms-of-service', '2', 'tr'),
      'GET',
      '/v0/documents/terms-of-service/versions/2/?language=tr',
    ],
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    [
      'oauthApplications, searched',
      (api: Api) => api.oauthApplications({ search: 'acme' }),
      'GET',
      '/v0/oauth-applications/?search=acme',
    ],
    [
      'registerOAuthApplication',
      (api: Api) =>
        api.registerOAuthApplication(
          { name: 'Acme', client_type: 'public', redirect_uris: ['https://a.test/cb'] },
          KEY
        ),
      'POST',
      '/v0/oauth-applications/',
    ],
    [
      'deleteOAuthApplication',
      (api: Api) => api.deleteOAuthApplication(7, WRITE),
      'DELETE',
      '/v0/oauth-applications/7/',
    ],
    [
      'deleteReviewedOAuthApplication',
      (api: Api) => api.deleteReviewedOAuthApplication(7, WRITE),
      'DELETE',
      '/v0/oauth-application-reviews/7/',
    ],
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    [
      'attachments',
      (api: Api) => api.attachments({ library: 'legal', search: 'logo' }),
      'GET',
      '/v0/attachments/?library=legal&search=logo',
    ],
    ['attachment', (api: Api) => api.attachment('a1'), 'GET', '/v0/attachments/a1/'],
    ['attachmentHistory', (api: Api) => api.attachmentHistory('a1'), 'GET', '/v0/attachments/a1/history/'],
    [
      'changeAttachment',
      (api: Api) => api.changeAttachment('a1', { alt: 'Logo' }, WRITE),
      'PATCH',
      '/v0/attachments/a1/',
    ],
    ['deleteAttachment', (api: Api) => api.deleteAttachment('a1', WRITE), 'DELETE', '/v0/attachments/a1/'],
    [
      'addAttachmentToLibrary',
      (api: Api) => api.addAttachmentToLibrary('a1', 'shared', KEY),
      'POST',
      '/v0/attachments/a1/add-library/',
    ],
    [
      'removeAttachmentFromLibrary',
      (api: Api) => api.removeAttachmentFromLibrary('a1', 'shared', KEY),
      'POST',
      '/v0/attachments/a1/remove-library/',
    ],
    ['attachmentLibraries', (api: Api) => api.attachmentLibraries(), 'GET', '/v0/attachment-libraries/'],
{%- endif %}
    ['groups', (api: Api) => api.groups(), 'GET', '/v0/groups/'],
    ['labels', (api: Api) => api.labels(), 'GET', '/v0/labels/'],
    ['emailDomainLists', (api: Api) => api.emailDomainLists(), 'GET', '/v0/email-domain-lists/'],
    ['emailDomainList', (api: Api) => api.emailDomainList('d1'), 'GET', '/v0/email-domain-lists/d1/'],
    ['tasks', (api: Api) => api.tasks(), 'GET', '/v0/tasks/'],
    ['task', (api: Api) => api.task('ping'), 'GET', '/v0/tasks/ping/'],
    ['configureTask', (api: Api) => api.configureTask('ping', { log: null }, KEY), 'PATCH', '/v0/tasks/ping/'],
    ['taskRuns', (api: Api) => api.taskRuns(), 'GET', '/v0/task-runs/'],
    ['taskRun', (api: Api) => api.taskRun('r1'), 'GET', '/v0/task-runs/r1/'],
    ['startTask', (api: Api) => api.startTask({ task: 'ping' }, KEY), 'POST', '/v0/task-runs/'],
    ['cancelTaskRun', (api: Api) => api.cancelTaskRun('r1', KEY), 'POST', '/v0/task-runs/r1/cancel/'],
    ['runTaskAgain', (api: Api) => api.runTaskAgain('r1', KEY), 'POST', '/v0/task-runs/r1/run-again/'],
{%- if cookiecutter.people_export != "excluded" %}
    ['peopleColumns', (api: Api) => api.peopleColumns(), 'GET', '/v0/users/columns/'],
    ['peoplePreview', (api: Api) => api.peoplePreview({ tabular_rows: 5 }), 'GET', '/v0/users/preview/?tabular_rows=5'],
{%- endif %}
    ['label', (api: Api) => api.label('l1'), 'GET', '/v0/labels/l1/'],
    ['createLabel', (api: Api) => api.createLabel({ slug: 'x', name: 'X' }, KEY), 'POST', '/v0/labels/'],
    ['updateLabel', (api: Api) => api.updateLabel('l1', { name: 'X' }, WRITE), 'PATCH', '/v0/labels/l1/'],
    ['oneOffNotices', (api: Api) => api.oneOffNotices(), 'GET', '/v0/one-off-notices/'],
    ['oneOffNotice', (api: Api) => api.oneOffNotice('n1'), 'GET', '/v0/one-off-notices/n1/'],
    [
      'createOneOffNotice',
      (api: Api) => api.createOneOffNotice({ title: 'T', body: 'B', channels: ['inbox'] }, KEY),
      'POST',
      '/v0/one-off-notices/',
    ],
    [
      'updateOneOffNotice',
      (api: Api) => api.updateOneOffNotice('n1', { title: 'T' }, WRITE),
      'PATCH',
      '/v0/one-off-notices/n1/',
    ],
    ['deleteOneOffNotice', (api: Api) => api.deleteOneOffNotice('n1', WRITE), 'DELETE', '/v0/one-off-notices/n1/'],
    ['sendOneOffNotice', (api: Api) => api.sendOneOffNotice('n1', WRITE), 'POST', '/v0/one-off-notices/n1/send/'],
    ['oneOffReach', (api: Api) => api.oneOffReach({ labels: ['a'] }), 'POST', '/v0/one-off-notices/reach/'],
    ['deleteLabel', (api: Api) => api.deleteLabel('l1', WRITE), 'DELETE', '/v0/labels/l1/'],
    ['group', (api: Api) => api.group('g1'), 'GET', '/v0/groups/g1/'],
    ['createGroup', (api: Api) => api.createGroup({ name: 'ops' }, KEY), 'POST', '/v0/groups/'],
    ['updateGroup', (api: Api) => api.updateGroup('g1', { name: 'ops' }, WRITE), 'PATCH', '/v0/groups/g1/'],
    ['deleteGroup', (api: Api) => api.deleteGroup('g1', WRITE), 'DELETE', '/v0/groups/g1/'],
    ['featureGrants', (api: Api) => api.featureGrants({ holder: 'u1' }), 'GET', '/v0/feature-grants/?holder=u1'],
    ['declaredFeatures', (api: Api) => api.declaredFeatures(), 'GET', '/v0/feature-grants/declared/'],
    [
      'grantFeature',
      (api: Api) => api.grantFeature({ holder: 'u1', feature: 'webhooks', reference: '' }, KEY),
      'POST',
      '/v0/feature-grants/',
    ],
    ['revokeFeatureGrant', (api: Api) => api.revokeFeatureGrant('g1', KEY), 'DELETE', '/v0/feature-grants/g1/'],
    ['featureSettings', (api: Api) => api.featureSettings('u1'), 'GET', '/v0/feature-settings/?holder=u1'],
    ['featureChanges', (api: Api) => api.featureChanges('pro'), 'GET', '/v0/feature-changes/?feature=pro'],
    ['featureChanges', (api: Api) => api.featureChanges(), 'GET', '/v0/feature-changes/'],
    [
      'setNoticeChannelPolicy',
      (api: Api) => api.setNoticeChannelPolicy('k1', { channel: 'inbox', policy: 'never' }, KEY),
      'POST',
      '/v0/notifications/policies/k1/channel/',
    ],
    [
      'changeFeature',
      (api: Api) => api.changeFeature({ feature: 'pro', offered: true }, KEY),
      'POST',
      '/v0/feature-changes/change/',
    ],
    [
      'forceFeatureSetting',
      (api: Api) => api.forceFeatureSetting({ holder: 'u1', name: 'n', value: true, reason: 'r' }, KEY),
      'POST',
      '/v0/feature-settings/force/',
    ],
    [
      'releaseFeatureSetting',
      (api: Api) => api.releaseFeatureSetting({ holder: 'u1', name: 'n' }, KEY),
      'POST',
      '/v0/feature-settings/release/',
    ],
    ['noticeKindPolicies', (api: Api) => api.noticeKindPolicies(), 'GET', '/v0/notifications/policies/'],
    ['noticeKindPolicy', (api: Api) => api.noticeKindPolicy('k1'), 'GET', '/v0/notifications/policies/k1/'],
    [
      'noticeKindPolicyHistory',
      (api: Api) => api.noticeKindPolicyHistory('k1'),
      'GET',
      '/v0/notifications/policies/k1/history/',
    ],
{%- if cookiecutter.billing != "excluded" %}
    ['storeEvents', (api: Api) => api.storeEvents({ outcome: 'failed' }), 'GET', '/v0/store-events/?outcome=failed'],
    ['storeEventTypes', (api: Api) => api.storeEventTypes(), 'GET', '/v0/store-events/types/'],
    ['storeEvent', (api: Api) => api.storeEvent('s1'), 'GET', '/v0/store-events/s1/'],
    ['retryStoreEvent', (api: Api) => api.retryStoreEvent('s1', KEY), 'POST', '/v0/store-events/s1/retry/'],
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    [
      'staffPersonalAccessTokens',
      (api: Api) => api.staffPersonalAccessTokens({ search: 'ci' }),
      'GET',
      '/v0/staff-personal-access-tokens/?search=ci',
    ],
    [
      'staffPersonalAccessToken',
      (api: Api) => api.staffPersonalAccessToken('t1'),
      'GET',
      '/v0/staff-personal-access-tokens/t1/',
    ],
    [
      'revokeStaffPersonalAccessToken',
      (api: Api) => api.revokeStaffPersonalAccessToken('t1', KEY),
      'DELETE',
      '/v0/staff-personal-access-tokens/t1/',
    ],
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    ['invitations', (api: Api) => api.invitations({ status: 'pending' }), 'GET', '/v0/invitations/?status=pending'],
    ['invitation', (api: Api) => api.invitation('i1'), 'GET', '/v0/invitations/i1/'],
    ['invite', (api: Api) => api.invite(INVITE, KEY), 'POST', '/v0/invitations/'],
    ['withdrawInvitation', (api: Api) => api.withdrawInvitation('i1', WRITE), 'DELETE', '/v0/invitations/i1/'],
    ['joinLinks', (api: Api) => api.joinLinks(), 'GET', '/v0/join-links/'],
    ['joinLink', (api: Api) => api.joinLink('l1'), 'GET', '/v0/join-links/l1/'],
    ['makeJoinLink', (api: Api) => api.makeJoinLink({ label: 'Onboarding' }, KEY), 'POST', '/v0/join-links/'],
    ['revokeJoinLink', (api: Api) => api.revokeJoinLink('l1', WRITE), 'POST', '/v0/join-links/l1/revoke/'],
    ['deleteJoinLink', (api: Api) => api.deleteJoinLink('l1', WRITE), 'DELETE', '/v0/join-links/l1/'],
    ['invitationByToken', (api: Api) => api.invitationByToken('tok'), 'GET', '/v0/invitation-tokens/tok/'],
    ['claimInvitation', (api: Api) => api.claimInvitation('tok'), 'POST', '/v0/invitation-tokens/tok/claim/'],
    ['declineInvitation', (api: Api) => api.declineInvitation('tok'), 'POST', '/v0/invitation-tokens/tok/decline/'],
    ['carriedInvitation', (api: Api) => api.carriedInvitation(), 'GET', '/v0/invitation-tokens/carried/'],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    ['everySupportSession', (api: Api) => api.everySupportSession(), 'GET', '/v0/support-sessions/'],
    ['staffSupportSession', (api: Api) => api.staffSupportSession('s1'), 'GET', '/v0/support-sessions/s1/'],
    ['supportSessionHistory', (api: Api) => api.supportSessionHistory('s1'), 'GET', '/v0/support-sessions/s1/history/'],
{%- endif %}
    ['siteSettings', (api: Api) => api.siteSettings(), 'GET', '/v0/site-settings/'],
    [
      'updateSiteSettings',
      (api: Api) => api.updateSiteSettings({ mail_the_people_signed_out: false }, WRITE),
      'PATCH',
      '/v0/site-settings/',
    ],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['oauthApplication', (api: Api) => api.oauthApplication(7), 'GET', '/v0/oauth-applications/7/'],
    [
      'updateOAuthApplication',
      (api: Api) => api.updateOAuthApplication(7, { name: 'Acme' }, WRITE),
      'PATCH',
      '/v0/oauth-applications/7/',
    ],
    [
      'disableOAuthApplication',
      (api: Api) => api.disableOAuthApplication(7, KEY),
      'POST',
      '/v0/oauth-applications/7/disable/',
    ],
    [
      'restoreOAuthApplication',
      (api: Api) => api.restoreOAuthApplication(7, KEY),
      'POST',
      '/v0/oauth-applications/7/restore/',
    ],
    [
      'rotateOAuthApplicationSecret',
      (api: Api) => api.rotateOAuthApplicationSecret(7, true, KEY),
      'POST',
      '/v0/oauth-applications/7/rotate-secret/',
    ],
    ['delegatableScopes', (api: Api) => api.delegatableScopes(), 'GET', '/v0/oauth-applications/delegatable-scopes/'],
    ['oauthApplicationReviews', (api: Api) => api.oauthApplicationReviews(), 'GET', '/v0/oauth-application-reviews/'],
    ['oauthApplicationReview', (api: Api) => api.oauthApplicationReview(7), 'GET', '/v0/oauth-application-reviews/7/'],
    [
      'approveOAuthApplication',
      (api: Api) => api.approveOAuthApplication(7, ['users:manage:user'], KEY, READ),
      'POST',
      '/v0/oauth-application-reviews/7/approve/',
    ],
    [
      'withdrawOAuthApplication',
      (api: Api) => api.withdrawOAuthApplication(7, KEY),
      'POST',
      '/v0/oauth-application-reviews/7/withdraw/',
    ],
{%- endif %}
    ['scheduledTasks', (api: Api) => api.scheduledTasks(), 'GET', '/v0/scheduled-tasks/'],
    [
      'scheduledTask',
      (api: Api) => api.scheduledTask('clear_expired_tokens'),
      'GET',
      '/v0/scheduled-tasks/clear_expired_tokens/',
    ],
    [
      'scheduledTaskHistory',
      (api: Api) => api.scheduledTaskHistory('clear_expired_tokens'),
      'GET',
      '/v0/scheduled-tasks/clear_expired_tokens/history/',
    ],
    [
      'rescheduleScheduledTask',
      (api: Api) => api.rescheduleScheduledTask('clear_expired_tokens', { crontab: '30 4 * * *' }, WRITE),
      'PATCH',
      '/v0/scheduled-tasks/clear_expired_tokens/',
    ],
    [
      'resetScheduledTask',
      (api: Api) => api.resetScheduledTask('clear_expired_tokens', KEY),
      'POST',
      '/v0/scheduled-tasks/clear_expired_tokens/reset/',
    ],
    [
      'pauseScheduledTask',
      (api: Api) => api.pauseScheduledTask('clear_expired_tokens', KEY),
      'POST',
      '/v0/scheduled-tasks/clear_expired_tokens/pause/',
    ],
    [
      'resumeScheduledTask',
      (api: Api) => api.resumeScheduledTask('clear_expired_tokens', KEY),
      'POST',
      '/v0/scheduled-tasks/clear_expired_tokens/resume/',
    ],
    [
      'runScheduledTask',
      (api: Api) => api.runScheduledTask('clear_expired_tokens', KEY),
      'POST',
      '/v0/scheduled-tasks/clear_expired_tokens/run/',
    ],
    ['users', (api: Api) => api.users(), 'GET', '/v0/users/'],
    ['permissions', (api: Api) => api.permissions(), 'GET', '/v0/users/permissions/'],
    ['user', (api: Api) => api.user('u1'), 'GET', '/v0/users/u1/'],
    ['secondFactorOf', (api: Api) => api.secondFactorOf('u1'), 'GET', '/v0/users/u1/second-factor/'],
    ['resetSecondFactor', (api: Api) => api.resetSecondFactor('u1', KEY), 'DELETE', '/v0/users/u1/second-factor/'],
    ['tryEmailAgain', (api: Api) => api.tryEmailAgain('u1', KEY), 'DELETE', '/v0/users/u1/refused-email/'],
    ['tryMyEmailAgain', (api: Api) => api.tryMyEmailAgain(KEY), 'DELETE', '/v0/users/me/refused-email/'],
    ['deleteAccountOf', (api: Api) => api.deleteAccountOf('u1', KEY), 'DELETE', '/v0/users/u1/account/'],
    ['updateUser', (api: Api) => api.updateUser('u1', { is_active: false }, WRITE), 'PATCH', '/v0/users/u1/'],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['authorizedApplications', (api: Api) => api.authorizedApplications(), 'GET', '/v0/authorized-applications/'],
    [
      'revokeAuthorizedApplication',
      (api: Api) => api.revokeAuthorizedApplication(7, KEY),
      'DELETE',
      '/v0/authorized-applications/7/',
    ],
    [
      'consentApplication',
      (api: Api) => api.consentApplication('the-client'),
      'GET',
      '/v0/consent-applications/the-client/',
    ],
    [
      'deviceAuthorization',
      (api: Api) => api.deviceAuthorization('BCDF-GHJK'),
      'GET',
      '/v0/device-authorizations/BCDF-GHJK/',
    ],
    [
      'approveDevice',
      (api: Api) => api.approveDevice('BCDFGHJK', KEY),
      'POST',
      '/v0/device-authorizations/BCDFGHJK/approve/',
    ],
    ['denyDevice', (api: Api) => api.denyDevice('BCDFGHJK', KEY), 'POST', '/v0/device-authorizations/BCDFGHJK/deny/'],
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['personalAccessTokens', (api: Api) => api.personalAccessTokens(), 'GET', '/v0/personal-access-tokens/'],
    [
      'deletePersonalAccessToken',
      (api: Api) => api.deletePersonalAccessToken('t1', KEY),
      'DELETE',
      '/v0/personal-access-tokens/t1/',
    ],
    [
      'personalAccessTokenScopes',
      (api: Api) => api.personalAccessTokenScopes(),
      'GET',
      '/v0/personal-access-tokens/scopes/',
    ],
{%- endif %}
    ['notifications', (api: Api) => api.notifications(), 'GET', '/v0/notifications/inbox/'],
    [
      'notifications, unread only',
      (api: Api) => api.notifications({ unread: true }),
      'GET',
      '/v0/notifications/inbox/?unread=true',
    ],
    [
      'notifications, one unread to count them',
      (api: Api) => api.notifications({ unread: true, page_size: 1 }),
      'GET',
      '/v0/notifications/inbox/?unread=true&page_size=1',
    ],
    ['markNotificationRead', (api: Api) => api.markNotificationRead('n1'), 'POST', '/v0/notifications/inbox/n1/read/'],
    [
      'markAllNotificationsRead',
      (api: Api) => api.markAllNotificationsRead(),
      'POST',
      '/v0/notifications/inbox/read-all/',
    ],
    ['notificationKinds', (api: Api) => api.notificationKinds(), 'GET', '/v0/notifications/kinds/'],
    ['devices', (api: Api) => api.devices(), 'GET', '/v0/notifications/devices/'],
    [
      'registerDevice',
      (api: Api) => api.registerDevice({ platform: 'apns', token: 'a1b2' }),
      'POST',
      '/v0/notifications/devices/',
    ],
    ['forgetDevice', (api: Api) => api.forgetDevice('d1'), 'DELETE', '/v0/notifications/devices/d1/'],
    [
      'forgetDeviceByToken',
      (api: Api) => api.forgetDeviceByToken({ platform: 'web', token: 'https://push.test/1' }),
      'POST',
      '/v0/notifications/devices/forget/',
    ],
    ['webPushKey', (api: Api) => api.webPushKey(), 'GET', '/v0/notifications/devices/web-push-key/'],
{%- if cookiecutter.webhooks != "excluded" %}
    ['notificationEndpoints', (api: Api) => api.notificationEndpoints(), 'GET', '/v0/notifications/endpoints/'],
    [
      'notificationEndpointVersions',
      (api: Api) => api.notificationEndpointVersions(),
      'GET',
      '/v0/notifications/endpoints/versions/',
    ],
    [
      'registerNotificationEndpoint',
      (api: Api) => api.registerNotificationEndpoint({ url: 'https://a.test/hook' }, KEY),
      'POST',
      '/v0/notifications/endpoints/',
    ],
    [
      'updateNotificationEndpoint',
      (api: Api) => api.updateNotificationEndpoint('e1', { is_active: false }, WRITE),
      'PATCH',
      '/v0/notifications/endpoints/e1/',
    ],
    [
      'deleteNotificationEndpoint',
      (api: Api) => api.deleteNotificationEndpoint('e1', WRITE),
      'DELETE',
      '/v0/notifications/endpoints/e1/',
    ],
    [
      'rotateNotificationEndpointSecret',
      (api: Api) => api.rotateNotificationEndpointSecret('e1', WRITE),
      'POST',
      '/v0/notifications/endpoints/e1/rotate-secret/',
    ],
    [
      'finishNotificationEndpointRotation',
      (api: Api) => api.finishNotificationEndpointRotation('e1', WRITE),
      'POST',
      '/v0/notifications/endpoints/e1/finish-rotation/',
    ],
    [
      'unparkNotificationEndpoint',
      (api: Api) => api.unparkNotificationEndpoint('e1', WRITE),
      'POST',
      '/v0/notifications/endpoints/e1/unpark/',
    ],
    [
      'staffWebhookEndpoints',
      (api: Api) => api.staffWebhookEndpoints({ standing: 'parked' }),
      'GET',
      '/v0/staff-webhook-endpoints/?standing=parked',
    ],
    ['staffWebhookEndpoint', (api: Api) => api.staffWebhookEndpoint('e1'), 'GET', '/v0/staff-webhook-endpoints/e1/'],
    [
      'unparkStaffWebhookEndpoint',
      (api: Api) => api.unparkStaffWebhookEndpoint('e1', KEY),
      'POST',
      '/v0/staff-webhook-endpoints/e1/unpark/',
    ],
    [
      'staffWebhookDeliveries',
      (api: Api) => api.staffWebhookDeliveries({ endpoint: 'e1' }),
      'GET',
      '/v0/staff-webhook-deliveries/?endpoint=e1',
    ],
    [
      'retryStaffWebhookDelivery',
      (api: Api) => api.retryStaffWebhookDelivery('d1', KEY),
      'POST',
      '/v0/staff-webhook-deliveries/d1/retry/',
    ],
{%- endif %}
    ['features', (api: Api) => api.features(), 'GET', '/v0/features/'],
{%- if cookiecutter.billing != "excluded" %}
    ['subscriptions', (api: Api) => api.subscriptions(), 'GET', '/v0/subscriptions/'],
{%- endif %}
    ['settings', (api: Api) => api.settings(), 'GET', '/v0/settings/'],
  ])('%s calls %s %s', async (_name, call, method, path) => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await call(new Api('https://api.example.test', { baseFetch }))
    const [request] = baseFetch.mock.calls[0]
    expect(request instanceof Request ? request.method : undefined).toBe(method)
    expect(String(request instanceof Request ? request.url : request)).toBe(`https://api.example.test${path}`)
  })

  it("sends the phone's token as its body", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    const device = { platform: 'fcm', token: 'a1b2', environment: 'production', app_id: '' } as const
    await new Api('https://api.example.test', { baseFetch }).registerDevice(device)
    const [request] = baseFetch.mock.calls[0]
    expect(await (request as Request).json()).toEqual(device)
  })

  it('sends the choice about a kind as its body', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await new Api('https://api.example.test', { baseFetch }).chooseNotifications('account_changed', false)
    const [request] = baseFetch.mock.calls[0]
    expect((request as Request).method).toBe('POST')
    expect(String((request as Request).url)).toBe('https://api.example.test/v0/notifications/subscriptions/')
    expect(await (request as Request).json()).toEqual({ kind: 'account_changed', enabled: false })
  })

  it('sends a setting as its name in the path and its typed value as the body', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await new Api('https://api.example.test', { baseFetch }).changeSetting(
      'token_lifetime_days',
      { type: 'int', value: 60 },
      READ
    )
    const [request] = baseFetch.mock.calls[0]
    expect((request as Request).method).toBe('PATCH')
    expect(String((request as Request).url)).toBe('https://api.example.test/v0/settings/token_lifetime_days/')
    expect(await (request as Request).json()).toEqual({ type: 'int', value: 60 })
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('sends the application to register as its body, under the idempotency key it was given', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    const data = { name: 'Acme', client_type: 'confidential' as const, redirect_uris: ['https://a.test/cb'] }
    await new Api('https://api.example.test', { baseFetch }).registerOAuthApplication(data, KEY)
    const [request, init] = baseFetch.mock.calls[0]
    expect(await (request as Request).json()).toEqual(data)
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('the-key')
  })
{%- endif %}

{%- if cookiecutter.webhooks != "excluded" %}

  it('sends the endpoint to register, and a change to one, as the body', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    const api = new Api('https://api.example.test', { baseFetch })
    const endpoint = { url: 'https://a.test/hook', kinds: [{ kind: 'account_changed' }] }
    await api.registerNotificationEndpoint(endpoint, KEY)
    await api.updateNotificationEndpoint('e1', { is_active: false }, WRITE)
    expect(await (baseFetch.mock.calls[0][0] as Request).json()).toEqual(endpoint)
    expect(await (baseFetch.mock.calls[1][0] as Request).json()).toEqual({ is_active: false })
  })
{%- endif %}

  it('asks which languages are offered', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await new Api('https://api.example.test', { baseFetch }).languages()
    const [request] = baseFetch.mock.calls[0] as [Request]
    expect([request.method, request.url]).toEqual(['GET', 'https://api.example.test/v0/languages/'])
  })

  it('asks what deleting the account does, and asks for it at the same address', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.accountDeletion()
    await api.requestAccountDeletion(KEY)
    const [read, ask] = baseFetch.mock.calls.map(([request]) => request as Request)
    expect([read.method, read.url]).toEqual(['GET', 'https://api.example.test/v0/users/me/deletion/'])
    expect([ask.method, ask.url]).toEqual(['POST', 'https://api.example.test/v0/users/me/deletion/'])
  })

  it("gives a birth date, says the store's word without one, and has people asked from a day", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.answerAge({ birth_date: '2001-07-03', time_zone: 'UTC' })
    await api.tooYoungByStore()
    await api.ageAsking()
    await api.askAges('2027-02-01', KEY)
    const sent = await Promise.all(
      baseFetch.mock.calls.map(async ([input]) => {
        const request = input as Request
        return [request.method, new URL(request.url).pathname, await request.text()]
      })
    )
    expect(sent).toEqual([
      ['POST', '/v0/users/me/age/', '{"birth_date":"2001-07-03","time_zone":"UTC"}'],
      ['POST', '/v0/users/me/age/store/', ''],
      ['GET', '/v0/age-asking/', ''],
      ['POST', '/v0/age-asking/', '{"day":"2027-02-01"}'],
    ])
  })
{%- if cookiecutter.data_export != "excluded" %}

  it("asks for a copy of one's own data, and for somebody else's, where each is kept", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.dataExports()
    await api.requestDataExport(KEY)
    await api.dataExportOf('u2')
    await api.requestDataExportFor('u2', KEY)
    expect(baseFetch.mock.calls.map(([request]) => [(request as Request).method, (request as Request).url])).toEqual([
      ['GET', 'https://api.example.test/v0/users/me/data-export/'],
      ['POST', 'https://api.example.test/v0/users/me/data-export/'],
      ['GET', 'https://api.example.test/v0/users/u2/data-export/'],
      ['POST', 'https://api.example.test/v0/users/u2/data-export/'],
    ])
    expect(dataExportPath('e1')).toBe('/v0/users/me/data-export/e1/download/')
  })
{%- endif %}

{%- if cookiecutter.personal_access_tokens != "excluded" %}

  it('sends the token to make as its body, under the idempotency key it was given', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 201 }))
    const data = { name: 'CI', scopes: ['users:manage:user'], expires_at: '2026-12-01T00:00:00Z' }
    await new Api('https://api.example.test', { baseFetch }).makePersonalAccessToken(data, KEY)
    const [request, init] = baseFetch.mock.calls[0]
    expect((request as Request).method).toBe('POST')
    expect(String((request as Request).url)).toBe('https://api.example.test/v0/personal-access-tokens/')
    expect(await (request as Request).json()).toEqual(data)
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('the-key')
  })
{%- endif %}

{%- if cookiecutter.impersonation != "excluded" %}

  it("starts with whom in the body and stops at the current one, and lists the person's support sessions", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.startImpersonation('u2', KEY)
    await api.stopImpersonation(KEY)
    await api.supportSessions()
    const [start, stop, list] = baseFetch.mock.calls.map(([request]) => request as Request)
    expect([start.method, start.url]).toEqual(['POST', 'https://api.example.test/v0/impersonation/'])
    expect(await start.json()).toEqual({ user: 'u2' })
    expect([stop.method, stop.url]).toEqual(['DELETE', 'https://api.example.test/v0/impersonation/current/'])
    expect([list.method, list.url]).toEqual(['GET', 'https://api.example.test/v0/users/me/support-sessions/'])
  })
{%- endif %}

  it.each([
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['approveDevice', (api: Api) => api.approveDevice('BCDFGHJK', KEY)],
    ['denyDevice', (api: Api) => api.denyDevice('BCDFGHJK', KEY)],
    ['revokeAuthorizedApplication', (api: Api) => api.revokeAuthorizedApplication(7, KEY)],
{%- endif %}
    ['requestAccountDeletion', (api: Api) => api.requestAccountDeletion(KEY)],
    ['askAges', (api: Api) => api.askAges(null, KEY)],
{%- if cookiecutter.data_export != "excluded" %}
    ['requestDataExport', (api: Api) => api.requestDataExport(KEY)],
    ['requestDataExportFor', (api: Api) => api.requestDataExportFor('u1', KEY)],
{%- endif %}
    ['grantFeature', (api: Api) => api.grantFeature({ holder: 'u1', feature: 'webhooks', reference: '' }, KEY)],
    ['revokeFeatureGrant', (api: Api) => api.revokeFeatureGrant('g1', KEY)],
    ['resetSecondFactor', (api: Api) => api.resetSecondFactor('u1', KEY)],
    ['tryEmailAgain', (api: Api) => api.tryEmailAgain('u1', KEY)],
    ['tryMyEmailAgain', (api: Api) => api.tryMyEmailAgain(KEY)],
    ['deleteAccountOf', (api: Api) => api.deleteAccountOf('u1', KEY)],
    [
      'forceFeatureSetting',
      (api: Api) => api.forceFeatureSetting({ holder: 'u1', name: 'n', value: 1, reason: 'r' }, KEY),
    ],
    ['releaseFeatureSetting', (api: Api) => api.releaseFeatureSetting({ holder: 'u1', name: 'n' }, KEY)],
    ['setNoticeChannelPolicy', (api: Api) => api.setNoticeChannelPolicy('k1', { channel: 'inbox', policy: null }, KEY)],
    ['changeFeature', (api: Api) => api.changeFeature({ feature: 'pro', offered: true }, KEY)],
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['revokeStaffPersonalAccessToken', (api: Api) => api.revokeStaffPersonalAccessToken('t1', KEY)],
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    ['invite', (api: Api) => api.invite(INVITE, KEY)],
    ['makeJoinLink', (api: Api) => api.makeJoinLink({ label: 'Onboarding' }, KEY)],
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    ['startImpersonation', (api: Api) => api.startImpersonation('u2', KEY)],
    ['stopImpersonation', (api: Api) => api.stopImpersonation(KEY)],
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    ['deletePersonalAccessToken', (api: Api) => api.deletePersonalAccessToken('t1', KEY)],
{%- endif %}
    ['updateMe', (api: Api) => api.updateMe({ language: 'en' }, WRITE)],
    ['updateUser', (api: Api) => api.updateUser('u1', { is_active: false }, WRITE)],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['updateOAuthApplication', (api: Api) => api.updateOAuthApplication(7, { name: 'Acme' }, WRITE)],
    ['deleteOAuthApplication', (api: Api) => api.deleteOAuthApplication(7, WRITE)],
    ['deleteReviewedOAuthApplication', (api: Api) => api.deleteReviewedOAuthApplication(7, WRITE)],
{%- endif %}
    ['createGroup', (api: Api) => api.createGroup({ name: 'ops' }, KEY)],
    ['updateGroup', (api: Api) => api.updateGroup('g1', { name: 'ops' }, WRITE)],
    ['deleteGroup', (api: Api) => api.deleteGroup('g1', WRITE)],
    ['updateSiteSettings', (api: Api) => api.updateSiteSettings({ mail_the_people_signed_out: false }, WRITE)],
    ['resetScheduledTask', (api: Api) => api.resetScheduledTask('clear_expired_tokens', KEY)],
    [
      'rescheduleScheduledTask',
      (api: Api) => api.rescheduleScheduledTask('clear_expired_tokens', { every: 60 }, WRITE),
    ],
    ['pauseScheduledTask', (api: Api) => api.pauseScheduledTask('clear_expired_tokens', KEY)],
    ['resumeScheduledTask', (api: Api) => api.resumeScheduledTask('clear_expired_tokens', KEY)],
    ['runScheduledTask', (api: Api) => api.runScheduledTask('clear_expired_tokens', KEY)],
{%- if cookiecutter.webhooks != "excluded" %}
    ['registerNotificationEndpoint', (api: Api) => api.registerNotificationEndpoint({ url: 'https://a.test' }, KEY)],
    ['updateNotificationEndpoint', (api: Api) => api.updateNotificationEndpoint('e1', { is_active: false }, WRITE)],
    ['deleteNotificationEndpoint', (api: Api) => api.deleteNotificationEndpoint('e1', WRITE)],
    ['rotateNotificationEndpointSecret', (api: Api) => api.rotateNotificationEndpointSecret('e1', WRITE)],
    ['finishNotificationEndpointRotation', (api: Api) => api.finishNotificationEndpointRotation('e1', WRITE)],
    ['unparkNotificationEndpoint', (api: Api) => api.unparkNotificationEndpoint('e1', WRITE)],
    ['unparkStaffWebhookEndpoint', (api: Api) => api.unparkStaffWebhookEndpoint('e1', KEY)],
    ['retryStaffWebhookDelivery', (api: Api) => api.retryStaffWebhookDelivery('d1', KEY)],
{%- endif %}
  ])('%s answers under the idempotency key it was given', async (_name, call) => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
    await call(new Api('https://api.example.test', { baseFetch }))
    const [, init] = baseFetch.mock.calls[0]
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('the-key')
  })

  it.each([
    [
      'rescheduleScheduledTask',
      (api: Api) => api.rescheduleScheduledTask('clear_expired_tokens', { every: 60 }, WRITE),
    ],
    ['updateMe', (api: Api) => api.updateMe({ language: 'en' }, WRITE)],
    ['updateUser', (api: Api) => api.updateUser('u1', { is_active: false }, WRITE)],
{%- if cookiecutter.oauth_provider != "excluded" %}
    ['updateOAuthApplication', (api: Api) => api.updateOAuthApplication(7, { name: 'Acme' }, WRITE)],
    ['deleteOAuthApplication', (api: Api) => api.deleteOAuthApplication(7, WRITE)],
    ['approveOAuthApplication', (api: Api) => api.approveOAuthApplication(7, [], KEY, READ)],
    ['deleteReviewedOAuthApplication', (api: Api) => api.deleteReviewedOAuthApplication(7, WRITE)],
{%- endif %}
    ['updateGroup', (api: Api) => api.updateGroup('g1', { name: 'ops' }, WRITE)],
    ['deleteGroup', (api: Api) => api.deleteGroup('g1', WRITE)],
    ['updateSiteSettings', (api: Api) => api.updateSiteSettings({ mail_the_people_signed_out: false }, WRITE)],
    ['changeSetting', (api: Api) => api.changeSetting('theme', { type: 'bool', value: true }, READ)],
{%- if cookiecutter.webhooks != "excluded" %}
    ['updateNotificationEndpoint', (api: Api) => api.updateNotificationEndpoint('e1', { is_active: false }, WRITE)],
    ['deleteNotificationEndpoint', (api: Api) => api.deleteNotificationEndpoint('e1', WRITE)],
    ['rotateNotificationEndpointSecret', (api: Api) => api.rotateNotificationEndpointSecret('e1', WRITE)],
    ['finishNotificationEndpointRotation', (api: Api) => api.finishNotificationEndpointRotation('e1', WRITE)],
    ['unparkNotificationEndpoint', (api: Api) => api.unparkNotificationEndpoint('e1', WRITE)],
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    ['withdrawInvitation', (api: Api) => api.withdrawInvitation('i1', WRITE)],
    ['revokeJoinLink', (api: Api) => api.revokeJoinLink('l1', WRITE)],
    ['deleteJoinLink', (api: Api) => api.deleteJoinLink('l1', WRITE)],
{%- endif %}
  ])('%s names the version it was made against', async (_name, call) => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await call(new Api('https://api.example.test', { baseFetch }))
    const [, init] = baseFetch.mock.calls[0]
    expect(new Headers(init?.headers).get('If-Match')).toBe('"3"')
  })
{%- if cookiecutter.oauth_provider != "excluded" %}

  it('approves under both its idempotency key and the version it was made against', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    await new Api('https://api.example.test', { baseFetch }).approveOAuthApplication(7, [], KEY, {
      ...READ,
      'Idempotency-Key': 'a-hook-key',
    })
    const [, init] = baseFetch.mock.calls[0]
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('the-key')
  })
{%- endif %}

  it("asks for one user's history through the path and passes its query through", async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    await api.userHistory('user-1', { action: 'update', page: 2 })
    const [request] = baseFetch.mock.calls[0]
    expect(String(request instanceof Request ? request.url : request)).toBe(
      'https://api.example.test/v0/users/user-1/history/?action=update&page=2'
    )
  })

  // Held by the type checker, not at runtime: each line fails to compile unless the client refuses it.
  it('refuses at compile time a write that never decided its version or its key', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    const api = new Api('https://api.example.test', { baseFetch })
    // @ts-expect-error - a hand-built If-Match is not ifMatch() or anyVersion()
    await api.updateMe({ language: 'en' }, { 'If-Match': '"3"' })
{%- if cookiecutter.oauth_provider == "excluded" %}
    // @ts-expect-error - nor are headers with no version at all
    await api.deleteGroup('g1', {})
    // @ts-expect-error - a version without a key is refused too
    await api.updateGroup('g1', { name: 'ops' }, READ)
    // @ts-expect-error - a plain string is no idempotency key
    await api.pauseScheduledTask('clear_expired_tokens', 'the-key')
{%- else %}
    // @ts-expect-error - nor are headers with no version at all
    await api.deleteOAuthApplication(7, {})
    // @ts-expect-error - a version without a key is refused too
    await api.updateOAuthApplication(7, { name: 'Acme' }, READ)
    // @ts-expect-error - a plain string is no idempotency key
    await api.withdrawOAuthApplication(7, 'the-key')
{%- endif %}
    expect(baseFetch).toHaveBeenCalledTimes(4)
  })
})
