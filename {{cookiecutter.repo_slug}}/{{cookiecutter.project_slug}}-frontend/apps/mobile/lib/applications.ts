import { type ApiType, detailOf, messagesOf, toFormErrors } from '@{{ cookiecutter.repo_slug }}/api'

import type { TFunction } from 'i18next'

export type Application = ApiType<'Application'>
export type Grant = ApiType<'ApplicationAuthorizationGrantType'>
export type Approval = ApiType<'ApplicationApproval'>
export type Scope = { name: string; label: string }

/** What its owner may change about an application, as typed: its redirect URIs one to a line. */
export type ApplicationForm = { name: string; description: string; redirectUris: string; scopes: string[] }

export const REDIRECT_GRANT: Grant = 'authorization-code'
// RFC 8628's name for the grant a command line uses: it shows a code, and somebody enters it here.
export const DEVICE_GRANT: Grant = 'urn:ietf:params:oauth:grant-type:device_code'

export function grantLabel(grant: Grant, t: TFunction): string {
  return grant === DEVICE_GRANT ? t('applicationGrantDevice') : t('applicationGrantRedirect')
}

/** Spelled out per state: the key check only finds a literal key. */
export function approvalLabel(approval: Approval, t: TFunction): string {
  const labels: Record<Approval, string> = {
    pending: t('applicationApprovalPending'),
    approved: t('applicationApprovalApproved'),
    withdrawn: t('applicationApprovalWithdrawn'),
    disabled: t('applicationApprovalDisabled'),
  }
  return labels[approval]
}

export function formOf(application: Application): ApplicationForm {
  return {
    name: application.name,
    description: application.description ?? '',
    redirectUris: (application.redirect_uris ?? []).join('\n'),
    scopes: application.requested_scopes ?? [],
  }
}

/** One redirect URI per line, blank lines dropped; the backend validates the rest. */
export function redirectUrisFrom(typed: string): string[] {
  return typed
    .split('\n')
    .map((uri) => uri.trim())
    .filter(Boolean)
}

/** Why `form` can't be sent yet, in words; undefined when it can. A device is sent back nowhere. */
export function missingFrom(form: ApplicationForm, grant: Grant, t: TFunction): string | undefined {
  if (!form.name.trim()) return t('applicationNameRequired')
  if (grant !== DEVICE_GRANT && redirectUrisFrom(form.redirectUris).length === 0)
    return t('applicationRedirectUrisRequired')
  return undefined
}

/** What the backend said is wrong, about a field or not, else `fallback`. */
export function refusalMessage(refusal: unknown, fallback: string): string {
  return messagesOf(toFormErrors(refusal)) ?? detailOf(refusal) ?? fallback
}
