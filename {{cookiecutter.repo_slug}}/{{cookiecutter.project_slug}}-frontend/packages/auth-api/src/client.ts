import { createOpenApiClient } from './httpClient'
import type { paths } from './schema'
import { createDjangoFetch } from '@isikk/core'

type Body<P extends keyof paths> = paths[P] extends {
  post: { requestBody: { content: { 'application/json': infer B } } }
}
  ? B
  : never
export type SignupBody = Body<'/v0/browser/auth/signup'>
{%- if cookiecutter.social_login != "excluded" %}
export type ProviderSignupBody = Body<'/v0/browser/auth/provider/signup'>
{%- endif %}

// The acts of a signed-in person the backend asks a fresh proof before. Not the password's, whose change sends the old
// one, nor adding a second factor, which is proved for before its secret is handed out.
const GATED: ReadonlySet<string> = new Set([
  'POST /v0/browser/account/email',
  'PATCH /v0/browser/account/email',
  'DELETE /v0/browser/account/email',
{%- if cookiecutter.phone != "excluded" %}
  'POST /v0/browser/account/phone',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
  'DELETE /v0/browser/account/providers',
{%- endif %}
  'DELETE /v0/browser/auth/sessions',
])

export type AuthApiOptions = {
  csrfCookieName?: string
  cookieHeader?: string
  baseFetch?: typeof fetch
  /** As the main API's: called before each request a fresh proof is asked for, and throws to refuse one that a proof
   *  couldn't bring back. */
  gate?: (operation: string) => void
}

export const SESSION_PATH = '/v0/browser/auth/session'
{%- if cookiecutter.social_login != "excluded" %}
// Submitted as a real HTML form, not fetch(), so the browser follows the 302 to the provider.
export const PROVIDER_REDIRECT_PATH = '/v0/browser/auth/provider/redirect'
// Also a form submission: sends a signed-in person back to their provider to prove it is them.
export const PROVIDER_REAUTHENTICATE_PATH = '/v0/browser/auth/provider/reauthenticate'
{%- endif %}

export class AuthApi {
  client: ReturnType<typeof createOpenApiClient<paths>>

  constructor(baseUrl: string, { csrfCookieName = 'csrftoken', cookieHeader, baseFetch, gate }: AuthApiOptions = {}) {
    // A first-ever visitor has no csrftoken cookie yet, so the browser primes it with one harmless GET.
    const primeUrl = `${baseUrl}${SESSION_PATH}`
    const fetch = createDjangoFetch({ baseUrl, csrfCookieName, cookieHeader, baseFetch, primeUrl })
    this.client = createOpenApiClient<paths>({ baseUrl, fetch })
    if (gate)
      this.client.use({
        onRequest({ request, schemaPath }) {
          const operation = `${request.method} ${schemaPath}`
          if (GATED.has(operation)) gate(operation)
          return request
        },
      })
  }

  async session() {
    return this.client.GET('/v0/browser/auth/session')
  }

  async isAuthenticated(): Promise<boolean> {
    const { data, error } = await this.session()
    // A 401 can still mean "authenticated, flow pending" - only meta is reliable.
    return data?.meta.is_authenticated ?? error?.meta?.is_authenticated ?? false
  }

  async login(credentials: { username?: string; email?: string; phone?: string; password: string }) {
    return this.client.POST('/v0/browser/auth/login', { body: credentials })
  }

  async signup(data: SignupBody) {
    return this.client.POST('/v0/browser/auth/signup', { body: data })
  }
{%- if cookiecutter.phone != "excluded" %}

  async verifyPhone(code: string) {
    return this.client.POST('/v0/browser/auth/phone/verify', { body: { code } })
  }

  async resendPhoneCode() {
    return this.client.POST('/v0/browser/auth/phone/verify/resend')
  }

  async phone() {
    return this.client.GET('/v0/browser/account/phone')
  }

  // At signup's code step this corrects the number just texted; signed in, it asks for a proof first.
  async changePhone(phone: string) {
    return this.client.POST('/v0/browser/account/phone', { body: { phone } })
  }

  /** Forgets the new number waiting for its code. */
  async forgetNewPhone() {
    return this.client.DELETE('/v0/browser/account/phone')
  }
{%- endif %}

  async logout() {
    return this.client.DELETE('/v0/browser/auth/session')
  }

  async reauthenticate(password: string) {
    return this.client.POST('/v0/browser/auth/reauthenticate', { body: { password } })
  }

  async requestReauthenticationCode(recipient: { email: string } | { phone: string }) {
    return this.client.POST('/v0/browser/auth/reauthenticate/code/request', { body: recipient })
  }

  async confirmReauthenticationCode(code: string) {
    return this.client.POST('/v0/browser/auth/reauthenticate/code/confirm', { body: { code } })
  }

  async requestPasswordReset(email: string) {
    return this.client.POST('/v0/browser/auth/password/request', { body: { email } })
  }

  async resetPassword(key: string, password: string) {
    return this.client.POST('/v0/browser/auth/password/reset', { body: { key, password } })
  }

  async changePassword(data: { current_password?: string; new_password: string }) {
    return this.client.POST('/v0/browser/account/password/change', { body: data })
  }

  async verifyEmail(key: string) {
    return this.client.POST('/v0/browser/auth/email/verify', { body: { key } })
  }
{%- if cookiecutter.invitations != "excluded" %}

  /** Whose code this sign-in waits for, when an invitation named the address; no data otherwise. */
  async awaitedEmailCode() {
    return this.client.GET('/v0/browser/auth/email/verify')
  }

  async resendEmailCode() {
    return this.client.POST('/v0/browser/auth/email/verify/resend')
  }
{%- endif %}

  async emails() {
    return this.client.GET('/v0/browser/account/email')
  }

  async addEmail(email: string) {
    return this.client.POST('/v0/browser/account/email', { body: { email } })
  }

  async removeEmail(email: string) {
    return this.client.DELETE('/v0/browser/account/email', { body: { email } })
  }

  async makeEmailPrimary(email: string) {
    return this.client.PATCH('/v0/browser/account/email', { body: { email, primary: true } })
  }

  async resendEmailVerification(email: string) {
    return this.client.PUT('/v0/browser/account/email', { body: { email } })
  }

{%- if cookiecutter.social_login != "excluded" %}

  async providers() {
    return this.client.GET('/v0/browser/account/providers')
  }

  async disconnectProvider(provider: string, account: string) {
    return this.client.DELETE('/v0/browser/account/providers', { body: { provider, account } })
  }
{%- endif %}

  async sessions() {
    return this.client.GET('/v0/browser/auth/sessions')
  }

  // Ending the current session too means the response can come back unauthenticated.
  async endSessions(sessions: number[]) {
    return this.client.DELETE('/v0/browser/auth/sessions', { body: { sessions } })
  }

  // An empty `sessions` array is a 400, not a no-op, so the lone-session case returns the list.
  async endOtherSessions() {
    const listed = await this.sessions()
    const others = (listed.data?.data ?? []).filter((session) => !session.is_current)
    if (others.length === 0) {
      return listed
    }
    return this.endSessions(others.map((session) => session.id))
  }

  async config() {
    return this.client.GET('/v0/browser/config')
  }

  async completeMfaChallenge(code: string) {
    return this.client.POST('/v0/browser/auth/2fa/authenticate', { body: { code } })
  }

  async passkeyLoginOptions() {
    return this.client.GET('/v0/browser/auth/webauthn/login')
  }

  async loginWithPasskey(credential: Record<string, unknown>) {
    return this.client.POST('/v0/browser/auth/webauthn/login', { body: { credential } })
  }

  async webauthnChallengeOptions() {
    return this.client.GET('/v0/browser/auth/webauthn/authenticate')
  }

  async completeWebauthnChallenge(credential: Record<string, unknown>) {
    return this.client.POST('/v0/browser/auth/webauthn/authenticate', { body: { credential } })
  }

  async reauthenticateWithCode(code: string) {
    return this.client.POST('/v0/browser/auth/2fa/reauthenticate', { body: { code } })
  }

  async webauthnReauthenticationOptions() {
    return this.client.GET('/v0/browser/auth/webauthn/reauthenticate')
  }

  async reauthenticateWithWebauthn(credential: Record<string, unknown>) {
    return this.client.POST('/v0/browser/auth/webauthn/reauthenticate', { body: { credential } })
  }

  async authenticators() {
    return this.client.GET('/v0/browser/account/authenticators')
  }

  // A 404 means no TOTP yet, and carries a fresh secret to enroll.
  async totpStatus() {
    return this.client.GET('/v0/browser/account/authenticators/totp')
  }

  async activateTotp(code: string) {
    return this.client.POST('/v0/browser/account/authenticators/totp', { body: { code } })
  }

  async deactivateTotp() {
    return this.client.DELETE('/v0/browser/account/authenticators/totp')
  }

  async recoveryCodes() {
    return this.client.GET('/v0/browser/account/authenticators/recovery-codes')
  }

  async regenerateRecoveryCodes() {
    return this.client.POST('/v0/browser/account/authenticators/recovery-codes')
  }

  /** `passwordless` asks for a passkey that can sign in on its own: discoverable, and checking who holds it. */
  async webauthnCreationOptions(passwordless = false) {
    return this.client.GET('/v0/browser/account/authenticators/webauthn', {
      params: { query: passwordless ? { passwordless: '' } : {} },
    })
  }

  async addWebauthn(credential: Record<string, unknown>, name?: string) {
    return this.client.POST('/v0/browser/account/authenticators/webauthn', { body: { credential, name } })
  }

  async removeWebauthn(authenticators: number[]) {
    return this.client.DELETE('/v0/browser/account/authenticators/webauthn', { body: { authenticators } })
  }

{%- if cookiecutter.social_login != "excluded" %}

  async pendingProviderSignup() {
    return this.client.GET('/v0/browser/auth/provider/signup')
  }

  async completeProviderSignup(data: ProviderSignupBody) {
    return this.client.POST('/v0/browser/auth/provider/signup', { body: data })
  }
{%- endif %}
}
