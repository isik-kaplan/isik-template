import type { {% if cookiecutter.social_login != "excluded" %}ProviderSignupBody, {% endif %}SignupBody } from './client'
import { createOpenApiClient } from './httpClient'
import type { paths } from './schema'

// App.client's type names it, so it needs a public home in this entry's declarations too.
export { createOpenApiClient }

// Re-exported here, not via './index', which pulls in the browser client.
export {
  errorsOf,
  hasPendingVerifyEmail,
  needsReauthentication,
  pendingFlow,
  pendingMfaTypes,
} from '@isikk/core/allauth'
export type { AllauthError, AllauthErrorResponse } from '@isikk/core/allauth'

{% if cookiecutter.invitations != "excluded" %}export type { AwaitedCode } from './schema'

{% endif %}export type AppAuthApiOptions = {
  // Caller-supplied so this package stays testable without a React Native runtime.
  getToken: () => string | null | Promise<string | null>
  setToken: (token: string | null) => void | Promise<void>
  baseFetch?: typeof fetch
}

const SESSION_TOKEN_HEADER = 'X-Session-Token'

/** allauth's token-based app client for non-browser consumers. No CSRF: there is no ambient credential to forge. */
export class AppAuthApi {
  private getToken: AppAuthApiOptions['getToken']
  private setToken: AppAuthApiOptions['setToken']
  private baseFetch: typeof fetch
  client: ReturnType<typeof createOpenApiClient<paths>>

  constructor(baseUrl: string, options: AppAuthApiOptions) {
    this.getToken = options.getToken
    this.setToken = options.setToken
    // Looked up per call, not bound once: a fake installed after construction is the one used.
    this.baseFetch = options.baseFetch ?? ((input, init) => fetch(input, init))
    this.client = createOpenApiClient<paths>({ baseUrl, fetch: this.fetch })
  }

  private fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined)
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value))
    const token = await this.getToken()
    if (token) headers.set(SESSION_TOKEN_HEADER, token)
    const response = await this.baseFetch(input, { ...init, headers })
    // allauth may reissue the token on any response, success or not.
    await this.captureToken(response)
    return response
  }

  private async captureToken(response: Response): Promise<void> {
    let body: { meta?: { session_token?: string } } | undefined
    try {
      body = await response.clone().json()
    } catch {
      return
    }
    const token = body?.meta?.session_token
    if (token) await this.setToken(token)
  }

  async session() {
    return this.client.GET('/v0/app/auth/session')
  }

  async config() {
    return this.client.GET('/v0/app/config')
  }

  async isAuthenticated(): Promise<boolean> {
    const { data, error } = await this.session()
    // A 401 can still mean "authenticated, flow pending" - only meta is reliable.
    return data?.meta.is_authenticated ?? error?.meta?.is_authenticated ?? false
  }

  async login(credentials: { username?: string; email?: string; phone?: string; password: string }) {
    return this.client.POST('/v0/app/auth/login', { body: credentials })
  }

  async signup(data: SignupBody) {
    return this.client.POST('/v0/app/auth/signup', { body: data })
  }
{%- if cookiecutter.phone != "excluded" %}

  async verifyPhone(code: string) {
    return this.client.POST('/v0/app/auth/phone/verify', { body: { code } })
  }

  async resendPhoneCode() {
    return this.client.POST('/v0/app/auth/phone/verify/resend')
  }

  async phone() {
    return this.client.GET('/v0/app/account/phone')
  }

  // At signup's code step this corrects the number just texted; signed in, it asks for a proof first.
  async changePhone(phone: string) {
    return this.client.POST('/v0/app/account/phone', { body: { phone } })
  }

  /** Forgets the new number waiting for its code. */
  async forgetNewPhone() {
    return this.client.DELETE('/v0/app/account/phone')
  }
{%- endif %}

  async logout() {
    const result = await this.client.DELETE('/v0/app/auth/session')
    // A logout response may carry no new token, which would leave the dead one stored.
    await this.setToken(null)
    return result
  }

  async completeMfaChallenge(code: string) {
    return this.client.POST('/v0/app/auth/2fa/authenticate', { body: { code } })
  }

  async totpStatus() {
    return this.client.GET('/v0/app/account/authenticators/totp')
  }

  async activateTotp(code: string) {
    return this.client.POST('/v0/app/account/authenticators/totp', { body: { code } })
  }

  async authenticators() {
    return this.client.GET('/v0/app/account/authenticators')
  }

  async deactivateTotp() {
    return this.client.DELETE('/v0/app/account/authenticators/totp')
  }

  async recoveryCodes() {
    return this.client.GET('/v0/app/account/authenticators/recovery-codes')
  }

  /** `passwordless` asks for a passkey that can sign in on its own: discoverable, and checking who holds it. */
  async webauthnCreationOptions(passwordless = false) {
    return this.client.GET('/v0/app/account/authenticators/webauthn', {
      params: { query: passwordless ? { passwordless: '' } : {} },
    })
  }

  async addWebauthn(credential: Record<string, unknown>, name?: string) {
    return this.client.POST('/v0/app/account/authenticators/webauthn', { body: { credential, name } })
  }

  async removeWebauthn(authenticators: number[]) {
    return this.client.DELETE('/v0/app/account/authenticators/webauthn', { body: { authenticators } })
  }

  async passkeyLoginOptions() {
    return this.client.GET('/v0/app/auth/webauthn/login')
  }

  async loginWithPasskey(credential: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/webauthn/login', { body: { credential } })
  }

  async webauthnChallengeOptions() {
    return this.client.GET('/v0/app/auth/webauthn/authenticate')
  }

  async completeWebauthnChallenge(credential: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/webauthn/authenticate', { body: { credential } })
  }

  async webauthnReauthenticationOptions() {
    return this.client.GET('/v0/app/auth/webauthn/reauthenticate')
  }

  async reauthenticateWithWebauthn(credential: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/webauthn/reauthenticate', { body: { credential } })
  }

  async regenerateRecoveryCodes() {
    return this.client.POST('/v0/app/account/authenticators/recovery-codes')
  }

  async reauthenticateWithCode(code: string) {
    return this.client.POST('/v0/app/auth/2fa/reauthenticate', { body: { code } })
  }

  async reauthenticate(password: string) {
    return this.client.POST('/v0/app/auth/reauthenticate', { body: { password } })
  }

  async requestReauthenticationCode(recipient: { email: string } | { phone: string }) {
    return this.client.POST('/v0/app/auth/reauthenticate/code/request', { body: recipient })
  }

  async confirmReauthenticationCode(code: string) {
    return this.client.POST('/v0/app/auth/reauthenticate/code/confirm', { body: { code } })
  }

  async requestPasswordReset(email: string) {
    return this.client.POST('/v0/app/auth/password/request', { body: { email } })
  }

  async resetPassword(key: string, password: string) {
    return this.client.POST('/v0/app/auth/password/reset', { body: { key, password } })
  }

  async changePassword(data: { current_password?: string; new_password: string }) {
    return this.client.POST('/v0/app/account/password/change', { body: data })
  }

  async verifyEmail(key: string) {
    return this.client.POST('/v0/app/auth/email/verify', { body: { key } })
  }
{%- if cookiecutter.invitations != "excluded" %}

  /** Whose code this sign-in waits for, when an invitation named the address; no data otherwise. */
  async awaitedEmailCode() {
    return this.client.GET('/v0/app/auth/email/verify')
  }

  async resendEmailCode() {
    return this.client.POST('/v0/app/auth/email/verify/resend')
  }
{%- endif %}

  async emails() {
    return this.client.GET('/v0/app/account/email')
  }

  async addEmail(email: string) {
    return this.client.POST('/v0/app/account/email', { body: { email } })
  }

  async removeEmail(email: string) {
    return this.client.DELETE('/v0/app/account/email', { body: { email } })
  }

  async makeEmailPrimary(email: string) {
    return this.client.PATCH('/v0/app/account/email', { body: { email, primary: true } })
  }

  async resendEmailVerification(email: string) {
    return this.client.PUT('/v0/app/account/email', { body: { email } })
  }

{%- if cookiecutter.social_login != "excluded" %}

  async providers() {
    return this.client.GET('/v0/app/account/providers')
  }

  async disconnectProvider(provider: string, account: string) {
    return this.client.DELETE('/v0/app/account/providers', { body: { provider, account } })
  }
{%- endif %}

  async sessions() {
    return this.client.GET('/v0/app/auth/sessions')
  }

  // Ending the current session too means the response can come back unauthenticated.
  async endSessions(sessions: number[]) {
    return this.client.DELETE('/v0/app/auth/sessions', { body: { sessions } })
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

{%- if cookiecutter.social_login != "excluded" %}

  async pendingProviderSignup() {
    return this.client.GET('/v0/app/auth/provider/signup')
  }

  async completeProviderSignup(data: ProviderSignupBody) {
    return this.client.POST('/v0/app/auth/provider/signup', { body: data })
  }

  async loginWithProviderToken(provider: string, token: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/provider/token', { body: { provider, process: 'login', token } })
  }

  /** Adds the account the token is for to whoever is signed in; a stale sign-in proves itself first. */
  async connectWithProviderToken(provider: string, token: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/provider/token', { body: { provider, process: 'connect', token } })
  }

  /** On Android, the token Apple answered the browser with, once: `secret` is what the state was made from. */
  async appleTokenFromBrowser(answer: { secret: string; code: string }) {
    return this.client.POST('/v0/app/auth/provider/apple/token', { body: answer })
  }

  /** The nonce the next provider token must carry to prove it is them: the provider_token_reauthenticate flow. */
  async providerReauthenticationNonce() {
    return this.client.POST('/v0/app/auth/provider/reauthenticate/nonce')
  }

  async reauthenticateWithProviderToken(provider: string, token: Record<string, unknown>) {
    return this.client.POST('/v0/app/auth/provider/reauthenticate/token', {
      body: { provider, process: 'login', token },
    })
  }
{%- endif %}
}
