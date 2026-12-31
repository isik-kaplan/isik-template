{% if cookiecutter.social_login == "excluded" -%}
export { AuthApi, SESSION_PATH } from './client'
export type { AuthApiOptions, SignupBody } from './client'
{% else -%}
export { AuthApi, PROVIDER_REAUTHENTICATE_PATH, PROVIDER_REDIRECT_PATH, SESSION_PATH } from './client'
export type { AuthApiOptions, ProviderSignupBody, SignupBody } from './client'
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
export type { AwaitedCode, paths } from './schema'
{% else -%}
export type { paths } from './schema'
{% endif -%}
export {
  errorsOf,
  hasPendingVerifyEmail,
  needsReauthentication,
  pendingFlow,
  pendingMfaTypes,
} from '@isikk/core/allauth'
export type { AllauthError, AllauthErrorResponse } from '@isikk/core/allauth'
