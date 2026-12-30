'use client'

import type React from 'react'

import { X } from 'lucide-react'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { useWhen } from '@/lib/useDays'
import { useSettings } from '@/lib/useSettings'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Setting = ApiType<'Setting'>
type Feature = ApiType<'Feature'>

/** Why a setting is what it is, when that is anybody's but the person's own doing. */
export function whyOf(setting: Setting, t: Translate): string | null {
  if (setting.origin === 'forced') {
    return setting.forced_reason
      ? t('auth:profileSettingsForcedBecause', { reason: setting.forced_reason })
      : t('auth:profileSettingsForced')
  }
  if (setting.origin === 'feature_missing') return t('auth:profileSettingsNeedsFeature')
  if (setting.origin === 'limited') return t('auth:profileSettingsLimited')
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

/** What a select offers: a choice's choices (None among them, where it may be None), or yes, no and None. */
export function optionsOf(setting: Setting, t: Translate): Option[] | null {
  if ('choices' in setting) return setting.choices
  const nullLabel = nullLabelOf(setting)
  if (baseType(setting) !== 'bool' || nullLabel === null) return null
  return [
    { value: true, label: t('auth:profileSettingsOn') },
    { value: false, label: t('auth:profileSettingsOff') },
    { value: null, label: nullLabel },
  ]
}

/** The person's settings - each says what it is and why it's that value - and the features they have. */
export function SettingsList({
  initialSettings,
  initialEtag,
  features,
}: {
  initialSettings: Setting[]
  initialEtag: string | null
  features: Feature[]
}) {
  const { t } = useClientTranslation(['auth'])
  const { date } = useWhen()
  const { settings, drafts, setDrafts, pending, change } = useSettings({ initialSettings, initialEtag })

  function control(setting: Setting) {
    const disabled = !setting.may_change || pending === setting.name
    const options = optionsOf(setting, t)
    const nullLabel = nullLabelOf(setting)
    if (options) {
      // By position: None, true and a choice's own string would all read alike as an option's value.
      return (
        <select
          id={`setting_${setting.name}`}
          className="border border-border bg-background px-2 py-1 text-sm"
          value={String(options.findIndex((option) => option.value === setting.value))}
          disabled={disabled}
          onChange={(event) => change(setting, options[Number(event.target.value)].value)}
        >
          {options.map((option, index) => (
            <option key={index} value={String(index)}>
              {option.label}
            </option>
          ))}
        </select>
      )
    }
    if (setting.type === 'bool') {
      return (
        <input
          id={`setting_${setting.name}`}
          type="checkbox"
          checked={setting.value === true}
          disabled={disabled}
          onChange={(event) => change(setting, event.target.checked)}
        />
      )
    }
    const mayBeNone = nullLabel !== null
    const held = setting.value === null ? '' : String(setting.value)
    const draft = drafts[setting.name] ?? held
    const waits = pending === setting.name
    function drop() {
      setDrafts((current) => {
        const { [setting.name]: _dropped, ...rest } = current
        return rest
      })
    }
    function save(event: React.FormEvent) {
      event.preventDefault()
      change(setting, mayBeNone && draft.trim() === '' ? null : parsed(setting, draft))
    }
    return (
      <form method="post" onSubmit={save} className="flex items-center gap-2">
        <div className="relative w-36">
          <Input
            id={`setting_${setting.name}`}
            className={mayBeNone ? 'pr-9' : undefined}
            inputMode={baseType(setting) === 'int' || baseType(setting) === 'float' ? 'numeric' : undefined}
            // None reads in the field's own place, until something is typed over it.
            placeholder={nullLabel ?? undefined}
            value={draft}
            disabled={disabled}
            onChange={(event) => setDrafts((current) => ({ ...current, [setting.name]: event.target.value }))}
          />
          {mayBeNone && setting.may_change && draft !== '' && (
            <button
              type="button"
              aria-label={t('auth:profileSettingsBackTo', { value: nullLabel })}
              title={t('auth:profileSettingsBackTo', { value: nullLabel })}
              disabled={waits}
              onClick={() => (setting.value === null ? drop() : change(setting, null))}
              className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
        {setting.may_change && draft !== held && (
          <Button type="submit" size="sm" disabled={waits}>
            {t('auth:profileSettingsSave')}
          </Button>
        )}
      </form>
    )
  }

  const held = features.filter((feature) => feature.held)

  return (
    <>
      <SettingsPanel title={t('auth:profileSettingsTitle')} description={t('auth:profileSettingsPanelHint')}>
        <SettingsRows>
          {settings.map((setting) => {
            const why = whyOf(setting, t)
            return (
              <li key={setting.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                  <label htmlFor={`setting_${setting.name}`} className="text-sm font-medium">
                    {setting.label ?? setting.name}
                  </label>
                  {setting.description && <span className="text-sm text-muted-foreground">{setting.description}</span>}
                  {why && <span className="text-sm text-muted-foreground">{why}</span>}
                </div>
                {control(setting)}
              </li>
            )
          })}
        </SettingsRows>
      </SettingsPanel>
      <SettingsPanel title={t('auth:profileFeaturesTitle')} description={t('auth:profileFeaturesPanelHint')}>
        {held.length === 0 ? (
          <EmptyState>{t('auth:profileFeaturesNone')}</EmptyState>
        ) : (
          <SettingsRows>
            {held.map((feature) => {
              const ends = lastEnd(feature)
              return (
                <li key={feature.name} className="px-5 py-3 text-sm">
                  {feature.label ?? feature.name}
                  {ends ? ` · ${t('auth:profileFeaturesUntil', { date: date(ends) })}` : ''}
                </li>
              )
            })}
          </SettingsRows>
        )}
      </SettingsPanel>
    </>
  )
}
