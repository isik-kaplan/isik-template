import type { TFunction } from 'i18next'

/** A scope in words: sign-in scopes here, permissions from the backend as `described`; anything else
 *  shown as is rather than hidden from the person deciding. */
export function scopeLabel(scope: string, t: TFunction, described: Record<string, string>): string {
  if (scope === 'openid') return t('scopeOpenid')
  if (scope === 'profile') return t('scopeProfile')
  if (scope === 'email') return t('scopeEmail')
  // An own-property check: a scope named like an Object member (`constructor`) is still just a scope.
  return Object.hasOwn(described, scope) ? described[scope] : scope
}

/** The backend's scope list for `scopeLabel`; none when unreadable. */
export function describedScopes(scopes: { name: string; label: string }[] | undefined): Record<string, string> {
  return Object.fromEntries((scopes ?? []).map((scope) => [scope.name, scope.label]))
}
