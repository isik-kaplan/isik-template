import { GATED_OPERATIONS, isGated } from './gated'
import { createOpenApiClient } from './httpClient'
import type { components, paths } from './schema'
import type { ApiQuery } from './typeHelpers'
import { type IdempotencyKey, type Keyed, type Versioned, createDjangoFetch } from '@isikk/core'
{%- if cookiecutter.__attachments != "excluded" %}
import type {
  ReferenceGroup,
  ReferenceKind,
  ReferenceSearchRequest,
  ReferenceShown,
  ReferenceTypedMatch,
} from '@isikk/core/richtext/references'
{%- endif %}

export type ApiOptions = {
  csrfCookieName?: string
  // Server-side only: the incoming request's Cookie header, forwarded verbatim.
  cookieHeader?: string
  baseFetch?: typeof fetch
  /** Called before each request the backend asks a fresh proof for, with its `METHOD path`; it throws to refuse
   *  one sent where a proof couldn't bring it back. Unset, nothing is checked. */
  gate?: (operation: string) => void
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

/** A request's JSON body, read from a copy so it's still sent; null for none, or none that parses. */
async function jsonOf(request: Request): Promise<unknown> {
  try {
    return await request.clone().json()
  } catch {
    return null
  }
}

{% if cookiecutter.data_export != "excluded" %}/** Where the signed-in person downloads a copy of their data: a file, so a browser or a phone fetches it itself. */
export function dataExportPath(id: string): string {
  return `/v0/users/me/data-export/${id}/download/`
}

{% endif %}export class Api {
  client: ReturnType<typeof createOpenApiClient<paths>>

  constructor(baseUrl: string, { csrfCookieName = 'csrftoken', cookieHeader, baseFetch, gate }: ApiOptions = {}) {
    const fetch = createDjangoFetch({ baseUrl, csrfCookieName, cookieHeader, baseFetch })
    this.client = createOpenApiClient<paths>({ baseUrl, fetch })
    if (gate)
      this.client.use({
        async onRequest({ request, schemaPath }) {
          const operation = `${request.method} ${schemaPath}`
          if (!Object.prototype.hasOwnProperty.call(GATED_OPERATIONS, operation)) return request
          // Read only where a field in it decides; a body-less PATCH gates on nothing.
          const body = GATED_OPERATIONS[operation] === null ? null : await jsonOf(request)
          if (isGated(operation, body)) gate(operation)
          return request
        },
      })
  }

  /** What's new: each release's notes, newest first, in `language` where translated, for anybody. */
  async releaseNotes(language: string) {
    return this.client.GET('/v0/release-notes/', { params: { query: { language } } })
  }

  /** The languages people may see and pick, and the one everything falls back to, for anybody. */
  async languages() {
    return this.client.GET('/v0/languages/')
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

{% if cookiecutter.profile_photo != "excluded" %}  /** The signed-in person's photo from now on; the server crops it to a square. */
  async setPhoto(photo: Blob, headers: VersionedKeyedHeaders) {
    const body = new FormData()
    body.append('photo', photo)
    return this.client.PUT('/v0/users/me/photo/', {
      params: { header: versionedKeyed(headers) },
      // openapi-fetch sends a FormData body as it is, with its own boundary.
      body: body as unknown as NonNullable<
        paths['/v0/users/me/photo/']['put']['requestBody']
      >['content']['multipart/form-data'],
    })
  }

  async removePhoto(headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/users/me/photo/', { params: { header: versionedKeyed(headers) } })
  }

  async removePhotoOf(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/users/{id}/photo/', { params: { path: { id }, header: versionedKeyed(headers) } })
  }

{% endif %}  async reauthenticationFlows() {
    return this.client.GET('/v0/users/me/reauthentication/')
  }

  async accountDeletion() {
    return this.client.GET('/v0/users/me/deletion/')
  }

  /** The birth date their account waits for. Too young, the account is gone when this answers. */
  async answerAge(
    answer: NonNullable<paths['/v0/users/me/age/']['post']['requestBody']>['content']['application/json']
  ) {
    return this.client.POST('/v0/users/me/age/', { body: answer })
  }

  /** The phone's store says they are too young. Only ever that: no age, and nothing the server trusts to let in. */
  async tooYoungByStore() {
    return this.client.POST('/v0/users/me/age/store/')
  }

  /** How many people with an account don't show the age set, and from when they are asked. */
  async ageAsking() {
    return this.client.GET('/v0/age-asking/')
  }

  async askAges(day: string | null, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/age-asking/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { day },
    })
  }

  async requestAccountDeletion(idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/me/deletion/', { params: { header: { 'Idempotency-Key': idempotencyKey } } })
  }

{% if cookiecutter.data_export != "excluded" %}  /** The signed-in person's copies of their data, and when they may ask for the next. */
  async dataExports() {
    return this.client.GET('/v0/users/me/data-export/')
  }

  async requestDataExport(idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/me/data-export/', { params: { header: { 'Idempotency-Key': idempotencyKey } } })
  }

  /** How somebody's last copy stands, for staff: never what is in it. */
  async dataExportOf(id: string) {
    return this.client.GET('/v0/users/{id}/data-export/', { params: { path: { id } } })
  }

  async requestDataExportFor(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/{id}/data-export/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

{% endif %}{% if cookiecutter.impersonation != "excluded" %}  async startImpersonation(user: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/impersonation/', {
      body: { user },
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async stopImpersonation(idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/impersonation/current/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async supportSessions() {
    return this.client.GET('/v0/users/me/support-sessions/')
  }

  async everySupportSession(query?: ApiQuery<'/v0/support-sessions/'>) {
    return this.client.GET('/v0/support-sessions/', { params: { query } })
  }

  async staffSupportSession(id: string) {
    return this.client.GET('/v0/support-sessions/{id}/', { params: { path: { id } } })
  }

  async supportSessionHistory(id: string) {
    return this.client.GET('/v0/support-sessions/{id}/history/', { params: { path: { id } } })
  }

{% endif %}  async users(query?: ApiQuery<'/v0/users/'>) {
    return this.client.GET('/v0/users/', { params: { query } })
  }

  async permissions() {
    return this.client.GET('/v0/users/permissions/')
  }

  async user(id: string) {
    return this.client.GET('/v0/users/{id}/', { params: { path: { id } } })
  }

  async secondFactorOf(id: string) {
    return this.client.GET('/v0/users/{id}/second-factor/', { params: { path: { id } } })
  }

  async resetSecondFactor(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/users/{id}/second-factor/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async tryMyEmailAgain(idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/users/me/refused-email/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async tryEmailAgain(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/users/{id}/refused-email/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async resetSecondFactors(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/reset-second-factors/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async deleteAccountOf(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/users/{id}/account/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async deleteAccountsOf(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/delete-accounts/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async setPeopleActive(ids: string[], isActive: boolean, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/users/set-active/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids, is_active: isActive },
    })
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

  async userHistoryCounts(id: string, query?: ApiQuery<'/v0/users/{id}/history/counts/'>) {
    return this.client.GET('/v0/users/{id}/history/counts/', { params: { path: { id }, query } })
  }

  /** The days of `month` (2026-12) on which something happened to the account, in `timeZone`. */
  async userHistoryDays(id: string, month: string, timeZone: string) {
    return this.client.GET('/v0/users/{id}/history/days/', {
      params: { path: { id }, query: { month: `${month}-01` } },
      headers: { 'X-Time-Zone': timeZone },
    })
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

  async deleteGroups(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/groups/delete/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async labels(query?: ApiQuery<'/v0/labels/'>) {
    return this.client.GET('/v0/labels/', { params: { query } })
  }

  async label(id: string) {
    return this.client.GET('/v0/labels/{id}/', { params: { path: { id } } })
  }

  async createLabel(
    data: paths['/v0/labels/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/labels/', { body: data, params: { header: { 'Idempotency-Key': idempotencyKey } } })
  }

  async updateLabel(
    id: string,
    data: NonNullable<paths['/v0/labels/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/labels/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteLabel(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/labels/{id}/', { params: { path: { id }, header: versionedKeyed(headers) } })
  }

  async emailDomainLists(query?: ApiQuery<'/v0/email-domain-lists/'>) {
    return this.client.GET('/v0/email-domain-lists/', { params: { query } })
  }

  async emailDomainList(id: string) {
    return this.client.GET('/v0/email-domain-lists/{id}/', { params: { path: { id } } })
  }

  async createEmailDomainList(
    data: paths['/v0/email-domain-lists/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/email-domain-lists/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateEmailDomainList(
    id: string,
    data: NonNullable<paths['/v0/email-domain-lists/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/email-domain-lists/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteEmailDomainList(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/email-domain-lists/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async oneOffNotices(query?: ApiQuery<'/v0/one-off-notices/'>) {
    return this.client.GET('/v0/one-off-notices/', { params: { query } })
  }

  async oneOffNotice(id: string) {
    return this.client.GET('/v0/one-off-notices/{id}/', { params: { path: { id } } })
  }

  async createOneOffNotice(
    data: paths['/v0/one-off-notices/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/one-off-notices/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateOneOffNotice(
    id: string,
    data: NonNullable<paths['/v0/one-off-notices/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/one-off-notices/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteOneOffNotice(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/one-off-notices/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async sendOneOffNotice(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/one-off-notices/{id}/send/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  // Counts only, so it takes no key.
  async oneOffReach(audience: Record<string, string[]>) {
    return this.client.POST('/v0/one-off-notices/reach/', { body: { audience } })
  }

  async featureGrants(query?: ApiQuery<'/v0/feature-grants/'>) {
    return this.client.GET('/v0/feature-grants/', { params: { query } })
  }

  async declaredFeatures() {
    return this.client.GET('/v0/feature-grants/declared/')
  }

  async grantFeature(
    data: paths['/v0/feature-grants/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/feature-grants/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async revokeFeatureGrant(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/feature-grants/{id}/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async featureSettings(holder: string) {
    return this.client.GET('/v0/feature-settings/', { params: { query: { holder } } })
  }

  async forceFeatureSetting(
    data: paths['/v0/feature-settings/force/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/feature-settings/force/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async releaseFeatureSetting(
    data: paths['/v0/feature-settings/release/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/feature-settings/release/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  /** What `feature` changes in every effect, and whether it is offered; left out, the baseline. */
  async featureChanges(feature?: string) {
    return this.client.GET('/v0/feature-changes/', { params: { query: feature ? { feature } : {} } })
  }

  async changeFeature(
    // Every field has a default, so the schema calls the body optional; a change always sends one.
    data: NonNullable<paths['/v0/feature-changes/change/']['post']['requestBody']>['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/feature-changes/change/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async noticeKindPolicies() {
    return this.client.GET('/v0/notifications/policies/')
  }

  async noticeKindPolicy(id: string) {
    return this.client.GET('/v0/notifications/policies/{id}/', { params: { path: { id } } })
  }

  async noticeKindPolicyHistory(id: string) {
    return this.client.GET('/v0/notifications/policies/{id}/history/', { params: { path: { id } } })
  }

  /** Null as the policy puts back what the code says. */
  async setNoticeChannelPolicy(
    id: string,
    data: NonNullable<
      paths['/v0/notifications/policies/{id}/channel/']['post']['requestBody']
    >['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/notifications/policies/{id}/channel/', {
      body: data,
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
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
{%- if cookiecutter.oauth_provider != "excluded" %}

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
{%- endif %}

{%- if cookiecutter.people_export != "excluded" %}
  /** What an export of people may hold, in its groups. */
  async peopleColumns() {
    return this.client.GET('/v0/users/columns/')
  }

  /** The first rows of an export: the People page's own filters, and what was ticked. */
  async peoplePreview(query: ApiQuery<'/v0/users/preview/'>) {
    return this.client.GET('/v0/users/preview/', { params: { query } })
  }
{%- endif %}

  /** Every background task the caller may see, start or configure. */
  async tasks() {
    return this.client.GET('/v0/tasks/')
  }

  async task(name: string) {
    return this.client.GET('/v0/tasks/{name}/', { params: { path: { name } } })
  }

  async configureTask(name: string, body: components['schemas']['PatchedTaskRequest'], idempotencyKey: IdempotencyKey) {
    return this.client.PATCH('/v0/tasks/{name}/', {
      params: { path: { name }, header: { 'Idempotency-Key': idempotencyKey } },
      body,
    })
  }

  async taskRuns(query?: ApiQuery<'/v0/task-runs/'>) {
    return this.client.GET('/v0/task-runs/', { params: { query } })
  }

  async taskRun(id: string) {
    return this.client.GET('/v0/task-runs/{id}/', { params: { path: { id } } })
  }

  async startTask(body: components['schemas']['TaskStartRequest'], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/task-runs/', { params: { header: { 'Idempotency-Key': idempotencyKey } }, body })
  }

  async cancelTaskRun(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/task-runs/{id}/cancel/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async runTaskAgain(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/task-runs/{id}/run-again/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async scheduledTasks() {
    return this.client.GET('/v0/scheduled-tasks/')
  }

  async scheduledTask(name: string) {
    return this.client.GET('/v0/scheduled-tasks/{name}/', { params: { path: { name } } })
  }

  async scheduledTaskHistory(name: string) {
    return this.client.GET('/v0/scheduled-tasks/{name}/history/', { params: { path: { name } } })
  }

  async rescheduleScheduledTask(
    name: string,
    data: NonNullable<paths['/v0/scheduled-tasks/{name}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/scheduled-tasks/{name}/', {
      params: { path: { name }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async resetScheduledTask(name: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/scheduled-tasks/{name}/reset/', {
      params: { path: { name }, header: { 'Idempotency-Key': idempotencyKey } },
    })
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
{%- if cookiecutter.legal_documents != "excluded" %}

  async legalDocuments(language?: string) {
    return this.client.GET('/v0/documents/', { params: { query: { language } } })
  }

  async currentDocument(key: string, language?: string) {
    return this.client.GET('/v0/documents/{key}/', { params: { path: { key }, query: { language } } })
  }

  /** What the signed-in person still has to agree to before going on: usually nothing. `language` is for a client
   *  signed in by a token, whose saved language the server doesn't read. */
  async documentsToAgree(language?: string) {
    return this.client.GET('/v0/document-agreements/', { headers: { 'Accept-Language': language } })
  }

  /** Agrees to all of `texts` or none, and answers with what is still owed. */
  async agreeToDocuments(texts: string[], idempotencyKey: IdempotencyKey, language?: string) {
    return this.client.POST('/v0/document-agreements/', {
      body: { texts },
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      headers: { 'Accept-Language': language },
    })
  }

  async publishedDocumentVersion(key: string, label: string, language?: string) {
    return this.client.GET('/v0/documents/{key}/versions/{label}/', {
      params: { path: { key, label }, query: { language } },
    })
  }

  async documentVersion(id: string) {
    return this.client.GET('/v0/document-versions/{id}/', { params: { path: { id } } })
  }

  /** The legal texts that name this version's document. */
  async documentNamedIn(id: string) {
    return this.client.GET('/v0/document-versions/{id}/named-in/', { params: { path: { id } } })
  }

  async documentText(id: string) {
    return this.client.GET('/v0/document-texts/{id}/', { params: { path: { id } } })
  }

  async documentVersions(document: string) {
    return this.client.GET('/v0/document-versions/', { params: { query: { document } } })
  }

  async nextDocumentLabel(document: string) {
    return this.client.GET('/v0/document-versions/next-label/', { params: { query: { document } } })
  }

  async createDocumentVersion(
    data: paths['/v0/document-versions/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/document-versions/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateDocumentVersion(
    id: string,
    data: NonNullable<paths['/v0/document-versions/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/document-versions/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteDocumentVersion(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/document-versions/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async publishDocumentVersion(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/document-versions/{id}/publish/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async documentTexts(version: string) {
    return this.client.GET('/v0/document-texts/', { params: { query: { version } } })
  }

  async createDocumentText(
    data: paths['/v0/document-texts/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/document-texts/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async updateDocumentText(
    id: string,
    data: NonNullable<paths['/v0/document-texts/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/document-texts/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}

  // `field` is app_label.Model.field: the upload goes where that field keeps its files, in its libraries only.
  // Without one, it goes where the API keeps uploads of its own; a name and alt are the file's unless given.
  async uploadAttachment(
    file: File,
    into: { libraries: string[]; field?: string; name?: string; alt?: string },
    idempotencyKey: IdempotencyKey
  ) {
    const body = new FormData()
    body.append('file', file)
    for (const library of into.libraries) body.append('libraries', library)
    if (into.field) body.append('field', into.field)
    if (into.name) body.append('name', into.name)
    if (into.alt) body.append('alt', into.alt)
    return this.client.POST('/v0/attachments/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      // openapi-fetch sends a FormData body as it is, with the browser's own boundary.
      body: body as unknown as NonNullable<
        paths['/v0/attachments/']['post']['requestBody']
      >['content']['multipart/form-data'],
    })
  }

  async attachments(query?: ApiQuery<'/v0/attachments/'>) {
    return this.client.GET('/v0/attachments/', { params: { query } })
  }

  async attachment(id: string) {
    return this.client.GET('/v0/attachments/{id}/', { params: { path: { id } } })
  }

  async attachmentHistory(id: string, query?: ApiQuery<'/v0/attachments/{id}/history/'>) {
    return this.client.GET('/v0/attachments/{id}/history/', { params: { path: { id }, query } })
  }

  async changeAttachment(
    id: string,
    data: NonNullable<paths['/v0/attachments/{id}/']['patch']['requestBody']>['content']['application/json'],
    headers: VersionedKeyedHeaders
  ) {
    return this.client.PATCH('/v0/attachments/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
      body: data,
    })
  }

  async deleteAttachment(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/attachments/{id}/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async addAttachmentToLibrary(id: string, library: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/attachments/{id}/add-library/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
      body: { library },
    })
  }

  async removeAttachmentFromLibrary(id: string, library: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/attachments/{id}/remove-library/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
      body: { library },
    })
  }

  async attachmentLibraries() {
    return this.client.GET('/v0/attachment-libraries/')
  }

  /** What a rich text field may name, for its editor's picker: the shapes @isikk/core's createReferenceSearch takes.
   *  Each throws on a refusal, which the picker offers to try again. */
  references(field: string) {
    const answered = <T>({ data, response }: { data?: unknown; response: Response }): T => {
      if (data === undefined) throw new Error(`The reference search answered ${response.status}.`)
      return data as T
    }
    return {
      kinds: async () =>
        answered<ReferenceKind[]>(await this.client.GET('/v0/references/', { params: { query: { field } } })),
      search: async ({ query, kinds, cursor, filters, signal }: ReferenceSearchRequest) => {
        const narrowed = Object.entries(filters).flatMap(([kind, values]) =>
          Object.entries(values).map(([name, value]) => [`${kind}.${name}`, value])
        )
        const asked = { field, q: query, kind: kinds, ...(cursor && { cursor }), ...Object.fromEntries(narrowed) }
        return answered<{ groups: ReferenceGroup[] }>(
          await this.client.GET('/v0/references/search/', { params: { query: asked }, signal })
        )
      },
      target: async (kind: string, target: string) =>
        answered<{ shows: ReferenceShown[] }>(
          await this.client.GET('/v0/references/{kind}/{target}/', {
            params: { path: { kind, target }, query: { field } },
          })
        ),
      typed: async (texts: string[], signal: AbortSignal) =>
        answered<{ matches: ReferenceTypedMatch[] }>(
          await this.client.POST('/v0/references/typed/', { params: { query: { field } }, body: { texts }, signal })
        ),
      // The server's typed_limit: more texts in one request are refused.
      typedLimit: 100,
    }
  }
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}

  async authorizedApplications() {
    return this.client.GET('/v0/authorized-applications/')
  }

  async revokeAuthorizedApplication(id: number, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/authorized-applications/{id}/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  /** Who a consent page asks about, by client_id. */
  async consentApplication(clientId: string) {
    return this.client.GET('/v0/consent-applications/{client_id}/', { params: { path: { client_id: clientId } } })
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
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}

  /** People invited by email. Only the answer to inviting may carry the link, while the backend sends no mail. */
  async invitations(query?: ApiQuery<'/v0/invitations/'>) {
    return this.client.GET('/v0/invitations/', { params: { query } })
  }

  async invitation(id: string) {
    return this.client.GET('/v0/invitations/{id}/', { params: { path: { id } } })
  }

  async invite(
    data: paths['/v0/invitations/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/invitations/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async withdrawInvitation(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/invitations/{id}/', { params: { path: { id }, header: versionedKeyed(headers) } })
  }

  async withdrawInvitations(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/invitations/withdraw/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async joinLinks(query?: ApiQuery<'/v0/join-links/'>) {
    return this.client.GET('/v0/join-links/', { params: { query } })
  }

  async joinLink(id: string) {
    return this.client.GET('/v0/join-links/{id}/', { params: { path: { id } } })
  }

  /** A new join link; its answer is the only one that names the token beside the link it made. */
  async makeJoinLink(
    data: paths['/v0/join-links/']['post']['requestBody']['content']['application/json'],
    idempotencyKey: IdempotencyKey
  ) {
    return this.client.POST('/v0/join-links/', {
      body: data,
      params: { header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async revokeJoinLink(id: string, headers: VersionedKeyedHeaders) {
    return this.client.POST('/v0/join-links/{id}/revoke/', {
      params: { path: { id }, header: versionedKeyed(headers) },
    })
  }

  async revokeJoinLinks(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/join-links/revoke/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async deleteJoinLink(id: string, headers: VersionedKeyedHeaders) {
    return this.client.DELETE('/v0/join-links/{id}/', { params: { path: { id }, header: versionedKeyed(headers) } })
  }

  /** An invitation as whoever holds its token sees it; no sign-in. */
  async invitationByToken(token: string) {
    return this.client.GET('/v0/invitation-tokens/{token}/', { params: { path: { token } } })
  }

  /** Carries the invitation into this browser's signup. */
  async claimInvitation(token: string) {
    return this.client.POST('/v0/invitation-tokens/{token}/claim/', { params: { path: { token } } })
  }

  async declineInvitation(token: string) {
    return this.client.POST('/v0/invitation-tokens/{token}/decline/', { params: { path: { token } } })
  }

  /** Whether this browser's signup comes through an invitation, and the address it then needs. */
  async carriedInvitation() {
    return this.client.GET('/v0/invitation-tokens/carried/')
  }
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}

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

  async staffPersonalAccessTokens(query?: ApiQuery<'/v0/staff-personal-access-tokens/'>) {
    return this.client.GET('/v0/staff-personal-access-tokens/', { params: { query } })
  }

  async staffPersonalAccessToken(id: string) {
    return this.client.GET('/v0/staff-personal-access-tokens/{id}/', { params: { path: { id } } })
  }

  async revokeStaffPersonalAccessToken(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.DELETE('/v0/staff-personal-access-tokens/{id}/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async revokeStaffPersonalAccessTokens(ids: string[], idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/staff-personal-access-tokens/revoke/', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body: { ids },
    })
  }

  async personalAccessTokenScopes() {
    return this.client.GET('/v0/personal-access-tokens/scopes/')
  }
{%- endif %}

  async notifications(query: ApiQuery<'/v0/notifications/inbox/'> = {}) {
    return this.client.GET('/v0/notifications/inbox/', { params: { query } })
  }

  async notificationCounts(query?: ApiQuery<'/v0/notifications/inbox/counts/'>) {
    return this.client.GET('/v0/notifications/inbox/counts/', { params: { query } })
  }

  /** The days of `month` (2026-12) that have any, in `timeZone`. */
  async notificationDays(month: string, timeZone: string) {
    return this.client.GET('/v0/notifications/inbox/days/', {
      params: { query: { month: `${month}-01` } },
      headers: { 'X-Time-Zone': timeZone },
    })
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

  /** The phones and browsers this person's notifications are pushed to. */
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

  /** Forgets the caller's device with this token, if they have one: a browser knows its endpoint, not its id. */
  async forgetDeviceByToken(body: components['schemas']['ForgottenDeviceRequest']) {
    return this.client.POST('/v0/notifications/devices/forget/', { body })
  }

  /** What a browser subscribes to push with: null while web push is off. */
  async webPushKey() {
    return this.client.GET('/v0/notifications/devices/web-push-key/')
  }
{%- if cookiecutter.webhooks != "excluded" %}

  /** Where notifications are POSTed. A row's `secret` is only ever set in the answer that made it. */
  async notificationEndpoints(query?: ApiQuery<'/v0/notifications/endpoints/'>) {
    return this.client.GET('/v0/notifications/endpoints/', { params: { query } })
  }

  /** The webhook versions there are, newest `current`, and what each one changed. */
  async notificationEndpointVersions() {
    return this.client.GET('/v0/notifications/endpoints/versions/')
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

  /** Every webhook endpoint, for staff, with its standing and when it was last sent anything. */
  async staffWebhookEndpoints(query?: ApiQuery<'/v0/staff-webhook-endpoints/'>) {
    return this.client.GET('/v0/staff-webhook-endpoints/', { params: { query } })
  }

  async staffWebhookEndpoint(id: string) {
    return this.client.GET('/v0/staff-webhook-endpoints/{id}/', { params: { path: { id } } })
  }

  async unparkStaffWebhookEndpoint(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/staff-webhook-endpoints/{id}/unpark/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }

  async staffWebhookDeliveries(query?: ApiQuery<'/v0/staff-webhook-deliveries/'>) {
    return this.client.GET('/v0/staff-webhook-deliveries/', { params: { query } })
  }

  async retryStaffWebhookDelivery(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/staff-webhook-deliveries/{id}/retry/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }
{%- endif %}

  async features() {
    return this.client.GET('/v0/features/')
  }
{%- if cookiecutter.billing != "excluded" %}

  /** The signed-in person's store subscriptions, for showing: the features they hold decide what opens. */
  async subscriptions() {
    return this.client.GET('/v0/subscriptions/')
  }

  /** What the stores sent about purchases, for staff who may see it. */
  async storeEvents(query?: ApiQuery<'/v0/store-events/'>) {
    return this.client.GET('/v0/store-events/', { params: { query } })
  }

  /** Every type of event a store may send, and how staff read each. */
  async storeEventTypes() {
    return this.client.GET('/v0/store-events/types/')
  }

  async storeEvent(id: string) {
    return this.client.GET('/v0/store-events/{id}/', { params: { path: { id } } })
  }

  async retryStoreEvent(id: string, idempotencyKey: IdempotencyKey) {
    return this.client.POST('/v0/store-events/{id}/retry/', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    })
  }
{%- endif %}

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
