import { createOpenApiClient } from './httpClient'
import type { components, paths } from './schema'
import type { ApiQuery } from './typeHelpers'
import { type IdempotencyKey, type Keyed, type Versioned, createDjangoFetch } from '@isikk/core'

export type ApiOptions = {
  csrfCookieName?: string
  // Server-side only: the incoming request's Cookie header, forwarded verbatim.
  cookieHeader?: string
  baseFetch?: typeof fetch
}

export type WriteHeaders = { 'If-Match'?: string; 'Idempotency-Key'?: string }

/** Forgetting the version, or passing one that may be undefined, is a type error rather than a 428. */
export type VersionedHeaders = WriteHeaders & Versioned

/** A PATCH or DELETE needs both: a forgotten key is a type error too, not a 428. */
export type VersionedKeyedHeaders = VersionedHeaders & Keyed

// Only a deliberate `null` leaves If-Match out, which the backend refuses with a 428.
function versioned(headers: VersionedHeaders) {
  return headers as VersionedHeaders & { 'If-Match': string }
}

function versionedKeyed(headers: VersionedKeyedHeaders) {
  return headers as VersionedKeyedHeaders & { 'If-Match': string; 'Idempotency-Key': string }
}

export class Api {
  client: ReturnType<typeof createOpenApiClient<paths>>

  constructor(baseUrl: string, { csrfCookieName = 'csrftoken', cookieHeader, baseFetch }: ApiOptions = {}) {
    const fetch = createDjangoFetch({ baseUrl, csrfCookieName, cookieHeader, baseFetch })
    this.client = createOpenApiClient<paths>({ baseUrl, fetch })
  }

  async me() {
    return this.client.GET('/v0/users/me/')
  }

  // NonNullable: a PATCH body is optional in the generated document.
  async updateMe(
    data: NonNullable<paths['/v0/users/me/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/users/me/', { body: data, params: { header: versionedKeyed(headers) } })
  }

  async reauthenticationFlows() {
    return this.client.GET('/v0/users/me/reauthentication/')
  }

  async accountDeletion() {
    return this.client.GET('/v0/users/me/deletion/')
  }

  async requestAccountDeletion(idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/me/deletion/', { params: { header: { 'Idempotency-Key': idempotencyKey } } })
  }

  async users(query?: ApiQuery<'/v0/users/'>) {
    return this.client.GET('/v0/users/', { params: { query } })
  }

  async permissions() {
    return this.client.GET('/v0/users/permissions/')
  }

  async user(id: string) {
    return this.client.GET('/v0/users/{id}/', { params: { path: { id } } })
  }

  async updateUser(
    id: string,
    data: NonNullable<paths['/v0/users/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/users/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async userHistory(id: string, query?: ApiQuery<'/v0/users/{id}/history/'>) {
    return this.client.GET('/v0/users/{id}/history/', { params: { path: { id }, query } })
  }

  async groups(query?: ApiQuery<'/v0/groups/'>) {
    return this.client.GET('/v0/groups/', { params: { query } })
  }

  async group(id: string) {
    return this.client.GET('/v0/groups/{id}/', { params: { path: { id } } })
  }

  async createGroup(
    data: paths['/v0/groups/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/groups/', { body: data, params: { header: { 'Idempotency-Key': idempotencyKey } } })
  }

  async updateGroup(
    id: string,
    data: NonNullable<paths['/v0/groups/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/groups/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteGroup(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/groups/{id}/', { params: { path: { id }, header: versionedKeyed(headers) } })
  }

  async siteSettings() {
    return this.client.GET('/v0/site-settings/')
  }

  async updateSiteSettings(
    data: NonNullable<paths['/v0/site-settings/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/site-settings/', { params: { header: versionedKeyed(headers) }, body: data })
  }

  async oauthApplications(query?: ApiQuery<'/v0/oauth-applications/'>) {
    return this.client.GET('/v0/oauth-applications/', { params: { query } })
  }

  async registerOAuthApplication(
    data: paths['/v0/oauth-applications/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/oauth-applications/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async oauthApplication(id: number) {
    return this.client.GET('/v0/oauth-applications/{id}/', { params: { path: { id } } })
  }

  async updateOAuthApplication(
    id: number,
    data: NonNullable<paths['/v0/oauth-applications/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/oauth-applications/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteOAuthApplication(id: number, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/oauth-applications/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async disableOAuthApplication(id: number, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/oauth-applications/{id}/disable/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async restoreOAuthApplication(id: number, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/oauth-applications/{id}/restore/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async rotateOAuthApplicationSecret(id: number, revokeTokens: boolean, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/oauth-applications/{id}/rotate-secret/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
      body: { revoke_tokens: revokeTokens },
    })
  }

  async delegatableScopes() {
    return this.client.GET('/v0/oauth-applications/delegatable-scopes/')
  }

  async oauthApplicationReviews(query?: ApiQuery<'/v0/oauth-application-reviews/'>) {
    return this.client.GET('/v0/oauth-application-reviews/', { params: { query } })
  }

  async oauthApplicationReview(id: number) {
    return this.client.GET('/v0/oauth-application-reviews/{id}/', { params: { path: { id } } })
  }

  async approveOAuthApplication(
    id: number,
    approvedScopes: string[],
    idempotencyKey: IdempotencyKey,
    headers: VersionedHeaders
  ) {
    return this.client.POST('/v0/oauth-application-reviews/{id}/approve/', {
      params: { path: { id }, header: { ...versioned(headers), 'Idempotency-Key': idempotencyKey } },
      body: { approved_scopes: approvedScopes },
    })
  }

  async deleteReviewedOAuthApplication(id: number, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/oauth-application-reviews/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async withdrawOAuthApplication(id: number, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/oauth-application-reviews/{id}/withdraw/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async scheduledTasks() {
    return this.client.GET('/v0/scheduled-tasks/')
  }

  async pauseScheduledTask(name: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/scheduled-tasks/{name}/pause/', {
      params: { path: { name }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async resumeScheduledTask(name: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/scheduled-tasks/{name}/resume/', {
      params: { path: { name }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async runScheduledTask(name: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/scheduled-tasks/{name}/run/', {
      params: { path: { name }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async currentLegalDocument(key: string, language?: string) {
    return this.client.GET('/v0/legal-documents/{key}/', { params: { path: { key }, query: { language } } })
  }

  async legalDocumentVersion(id: string) {
    return this.client.GET('/v0/legal-document-versions/{id}/', { params: { path: { id } } })
  }

  async legalDocumentText(id: string) {
    return this.client.GET('/v0/legal-document-texts/{id}/', { params: { path: { id } } })
  }

  async legalDocumentVersions(document: string) {
    return this.client.GET('/v0/legal-document-versions/', { params: { query: { document } } })
  }

  async createLegalDocumentVersion(
    data: paths['/v0/legal-document-versions/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/legal-document-versions/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateLegalDocumentVersion(
    id: string,
    data: NonNullable<
      paths['/v0/legal-document-versions/{id}/']['patch']['requestBody']
    >['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/legal-document-versions/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteLegalDocumentVersion(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/legal-document-versions/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async publishLegalDocumentVersion(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/legal-document-versions/{id}/publish/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async legalDocumentTexts(version: string) {
    return this.client.GET('/v0/legal-document-texts/', { params: { query: { version } } })
  }

  async createLegalDocumentText(
    data: paths['/v0/legal-document-texts/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/legal-document-texts/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateLegalDocumentText(
    id: string,
    data: NonNullable<paths['/v0/legal-document-texts/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/legal-document-texts/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  // No Idempotency-Key: the same bytes are stored once, so sending them again answers the same attachment.
  async uploadAttachment(file: File) {
    const body = new FormData()
    body.append('file', file)
    return this.client.POST('/v0/attachments/', {
      // openapi-fetch sends a FormData body as it is, with the browser's own boundary.
      body: body as unknown as paths['/v0/attachments/']['post']['requestBody']['content']['multipart/form-data'],
    })
  }

  async authorizedApplications() {
    return this.client.GET('/v0/authorized-applications/')
  }

  async revokeAuthorizedApplication(id: number, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/authorized-applications/{id}/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async deviceAuthorization(userCode: string) {
    return this.client.GET('/v0/device-authorizations/{user_code}/', { params: { path: { user_code: userCode } } })
  }

  async approveDevice(userCode: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/device-authorizations/{user_code}/approve/', {
      params: { path: { user_code: userCode }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async denyDevice(userCode: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/device-authorizations/{user_code}/deny/', {
      params: { path: { user_code: userCode }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async personalAccessTokens() {
    return this.client.GET('/v0/personal-access-tokens/')
  }

  async makePersonalAccessToken(
    data: paths['/v0/personal-access-tokens/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/personal-access-tokens/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async deletePersonalAccessToken(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/personal-access-tokens/{id}/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async personalAccessTokenScopes() {
    return this.client.GET('/v0/personal-access-tokens/scopes/')
  }

  async notifications(query: ApiQuery<'/v0/notifications/inbox/'> = {}) {
    return this.client.GET('/v0/notifications/inbox/', { params: { query } })
  }

  async markNotificationRead(id: string) {
    return this.client.POST('/v0/notifications/inbox/{id}/read/', { params: { path: { id } } })
  }

  async markAllNotificationsRead() {
    return this.client.POST('/v0/notifications/inbox/read-all/')
  }

  /** Every kind there is and, on each channel, whether a person chooses (`may_change`) or staff chose for them (`forced`). */
  async notificationKinds() {
    return this.client.GET('/v0/notifications/kinds/')
  }

  /** On one `channel`, or with none on every channel the kind leaves to the person. */
  async chooseNotifications(kind: string, enabled: boolean, channel?: string) {
    return this.client.POST('/v0/notifications/subscriptions/', { body: { kind, enabled, channel } })
  }

  /** The phones this person's notifications are pushed to. */
  async devices() {
    return this.client.GET('/v0/notifications/devices/')
  }

  /** Needs no key: registering a token again moves it to the caller, so an app sends it at every start. */
  async registerDevice(body: components['schemas']['DeviceRequest']) {
    return this.client.POST('/v0/notifications/devices/', { body })
  }

  async forgetDevice(id: string) {
    return this.client.DELETE('/v0/notifications/devices/{id}/', { params: { path: { id } } })
  }
{%- if cookiecutter.webhooks != "none" %}

  /** Where notifications are POSTed. A row's `secret` is only ever set in the answer that made it. */
  async notificationEndpoints(query?: ApiQuery<'/v0/notifications/endpoints/'>) {
    return this.client.GET('/v0/notifications/endpoints/', { params: { query } })
  }

  async registerNotificationEndpoint(body: components['schemas']['EndpointRequest'], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/notifications/endpoints/', {
      body,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateNotificationEndpoint(
    id: string,
    body: components['schemas']['PatchedEndpointRequest'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/notifications/endpoints/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body,
    })
  }

  async deleteNotificationEndpoint(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/notifications/endpoints/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  /** Signs with the old secret and the new one until finishNotificationEndpointRotation. */
  async rotateNotificationEndpointSecret(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/notifications/endpoints/{id}/rotate-secret/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async finishNotificationEndpointRotation(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/notifications/endpoints/{id}/finish-rotation/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async unparkNotificationEndpoint(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/notifications/endpoints/{id}/unpark/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }
{%- endif %}

  async features() {
    return this.client.GET('/v0/features/')
  }

  /** The response's ETag is the version every change names. */
  async settings() {
    return this.client.GET('/v0/settings/')
  }

  async changeSetting(
    name: string,
    body: components['schemas']['PatchedSettingValueRequest'],
    headers: VersionedHeaders
  ) {
    return this.client.PATCH('/v0/settings/{name}/', { params: { path: { name }, header: versioned(headers) }, body })
  }
}
