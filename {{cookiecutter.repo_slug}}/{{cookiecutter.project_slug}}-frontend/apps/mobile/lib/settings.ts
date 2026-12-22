import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import type { TFunction } from 'i18next'

type Setting = ApiType<'Setting'>
type Feature = ApiType<'Feature'>

/** Why a setting is what it is, when that is anybody's but the person's own doing. */
export function whyOf(setting: Setting, t: TFunction): string | null {
  if (setting.origin === 'forced') {
    return setting.forced_reason ? t('settingsForcedBecause', { reason: setting.forced_reason }) : t('settingsForced')
  }
  if (setting.origin === 'feature_missing') return t('settingsNeedsFeature')
  if (setting.origin === 'limited') return t('settingsLimited')
  return null
}

/** When a feature stops, as the last of its grants ends; none while any grant never does. */
export function lastEnd(feature: Feature): string | null {
  const ends = feature.grants.map((grant) => grant.expires_at)
  if (ends.length === 0 || ends.includes(null)) return null
  return new Date(Math.max(...(ends as string[]).map((at) => Date.parse(at)))).toISOString()
}

/** The type a value of it has: an `_or_null` setting holds the same, or None. */
export function baseType(setting: Setting): string {
  return setting.type.replace('_or_null', '')
}

/** What None reads as on a setting that may be None, such as "No limit"; null on one that may not. */
export function nullLabelOf(setting: Setting): string | null {
  return 'null_label' in setting ? setting.null_label : null
}

/** The value a draft names, as the setting's own type; text it can't be is left to the backend to refuse. */
export function parsed(setting: Setting, draft: string): unknown {
  const type = baseType(setting)
  if (type === 'int' || type === 'float') return draft.trim() === '' ? draft : Number(draft)
  return draft
}

type Option = { value: unknown; label: string }

/** What a picker offers: a choice's choices (None among them, where it may be None), or yes, no and None. */
export function optionsOf(setting: Setting, t: TFunction): Option[] | null {
  if ('choices' in setting) return setting.choices
  const nullLabel = nullLabelOf(setting)
  if (baseType(setting) !== 'bool' || nullLabel === null) return null
  return [
    { value: true, label: t('settingsOn') },
    { value: false, label: t('settingsOff') },
    { value: null, label: nullLabel },
  ]
}
