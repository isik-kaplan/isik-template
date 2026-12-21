import type { Translate } from '@/i18n/config'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Status = ApiType<'FeatureGrant'>['status']

/** A grant's status in words. Spelled out per status: i18next-parser only finds a literal key. */
export function grantStatusLabel(status: Status, t: Translate): string {
  return status === 'active' ? t('auth:featureGrantStatusActive') : t('auth:featureGrantStatusRevoked')
}

/** Who granted it, in words; a source of the project's own that this doesn't know shows as its name. */
export function grantSourceLabel(source: string, t: Translate): string {
  if (source === 'staff') return t('auth:grantSourceStaff')
  if (source === 'trial') return t('auth:grantSourceTrial')
{%- if cookiecutter.billing != "excluded" %}
  if (source === 'revenuecat') return t('auth:grantSourceStore')
{%- endif %}
  return source
}

/** Why a setting has its value, in words. */
export function settingOriginLabel(origin: string, t: Translate): string {
  if (origin === 'forced') return t('auth:settingOriginForced')
  if (origin === 'own') return t('auth:settingOriginOwn')
  if (origin === 'limited') return t('auth:settingOriginLimited')
  if (origin === 'feature_missing') return t('auth:settingOriginFeatureMissing')
  return t('auth:settingOriginDefault')
}

/** A setting's value as staff read it. */
export function settingValueText(value: unknown): string {
  if (value === null || value === undefined) return '-'
  return typeof value === 'string' ? value : JSON.stringify(value)
}
