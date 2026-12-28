'use client'

import type React from 'react'
import { useId, useState } from 'react'

import {
  CheckSetting,
  ChoiceSetting,
  NumberSetting,
  SettingField,
  SettingsGroup,
} from '@/components/app-admin/settingsFields'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { languageName } from '@/lib/languageName'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Settings = ApiType<'SiteSettings'>
type Requirement = ApiType<'SiteSettingsMfaRequired'>
{%- if cookiecutter.oauth_provider != "excluded" %}
type ProviderMode = ApiType<'SiteSettingsOauthProviderMode'>
{%- endif %}
type Switches = {
  mfa_required: Requirement
  mfa_required_from: string | null
  mfa_pause_tokens: boolean
  self_deletion: boolean
  deletion_after_days: number
{%- if cookiecutter.oauth_provider != "excluded" %}
  oauth_provider_mode: ProviderMode
{%- endif %}
  app_session_days: number
  offered_languages: string[]
{%- if cookiecutter.profile_photo != "excluded" %}
  profile_photo: boolean
{%- endif %}
  delete_inactive: boolean
  inactive_after_days: number
  inactive_warning_days: number
  minimum_age: number
  store_age_check: boolean
  refuse_temporary_emails: boolean
  unclear_bounces: number
{%- if cookiecutter.data_export != "excluded" %}
  data_export: boolean
  data_export_every_days: number
  data_export_keep_days: number
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
  people_export: boolean
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
  offline: boolean
  offline_days: number
{%- endif %}
}

// The language everything falls back to: always offered.
const DEFAULT_LANGUAGE = 'en'

/** What the environment hands to the admin by saying `site`. A field it fixes shows its value there, greyed out, and
 * is never sent: the API refuses it. */
export function SiteSwitchesForm({
  settings,
  etag,
  mayChange,
}: {
  settings: Settings
  // The read's ETag header: the version this form was opened on.
  etag: string | null
  mayChange: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const fixed = settings.fixed as Record<keyof Switches, string | number | boolean | string[] | null>
  // The environment's value where it fixes one, else the site's own; no languages chosen yet is every one.
  const shown = Object.fromEntries(
    (Object.keys(fixed) as (keyof Switches)[]).map((name) => [
      name,
      fixed[name] ?? settings[name] ?? settings.languages,
    ])
  ) as unknown as Switches
  const ruleCaption = useId()
  const [values, setValues] = useState<Switches>(shown)
  const editable = (name: keyof Switches) => mayChange && fixed[name] === null
  const changes = Object.fromEntries(
    (Object.keys(values) as (keyof Switches)[])
      // By value: a language ticked off and on again is a new list, but no change.
      .filter((name) => editable(name) && JSON.stringify(values[name]) !== JSON.stringify(shown[name]))
      .map((name) => [name, values[name]])
  )
  const set = <Name extends keyof Switches>(name: Name, value: Switches[Name]) =>
    setValues((before) => ({ ...before, [name]: value }))
  // Spelled out because i18next-parser only finds a literal key.
  const requirements: Record<Requirement, string> = {
    off: t('auth:settingsMfaOff'),
    superusers: t('auth:settingsMfaSuperusers'),
    staff: t('auth:settingsMfaStaff'),
    everyone: t('auth:settingsMfaEveryone'),
  }
{%- if cookiecutter.oauth_provider != "excluded" %}
  const modes: Record<ProviderMode, string> = {
    off: t('auth:settingsProviderOff'),
    approval: t('auth:settingsProviderApproval'),
    auto: t('auth:settingsProviderAuto'),
  }
{%- endif %}

  const { run, isRunning } = usePageAct(
    'site-switches:save',
    (api, asked: { changes: Partial<Switches>; version: string | null }, { headers }) =>
      api.updateSiteSettings({ ...asked.changes, mail_the_people_signed_out: false }, headers),
    {
      version: ({ version }) => version,
      said: () => ({ done: t('auth:settingsSavedPlain'), failed: t('auth:settingsSaveError') }),
    }
  )

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void run({ changes, version: etag })
  }

  const toggleLanguage = (code: string, on: boolean) =>
    set(
      'offered_languages',
      settings.languages.filter((each) => (each === code ? on : values.offered_languages.includes(each)))
    )

  /** What a field needs to show `name` and change it. */
  const setting = <Name extends keyof Switches>(name: Name) => ({
    value: values[name],
    disabled: !editable(name),
    note: fixed[name] === null ? undefined : t('auth:settingsFixed'),
    onValue: (value: Switches[Name]) => set(name, value),
  })

  return (
    <form method="post" onSubmit={handleSubmit}>
      <SettingsGroup first legend={t('auth:settingsMfaLegend')} className="pt-3">
        {values.mfa_required in requirements ? (
          <ChoiceSetting {...setting('mfa_required')} label={t('auth:settingsMfaRequired')} choices={requirements} />
        ) : (
          // A rule of the project's own, named by its dotted path. It's no control, so its caption only names it.
          <div className="flex flex-col gap-1">
            <span id={ruleCaption}>{t('auth:settingsMfaRequired')}</span>
            <code aria-labelledby={ruleCaption} className="font-mono text-xs">
              {values.mfa_required}
            </code>
            <span className="text-xs text-muted-foreground">{t('auth:settingsFixed')}</span>
          </div>
        )}
        <SettingField
          label={t('auth:settingsMfaFrom')}
          hint={t('auth:settingsMfaFromHint')}
          note={setting('mfa_required_from').note}
        >
          {(id) => (
            <Input
              id={id}
              type="date"
              className="w-fit"
              value={values.mfa_required_from ?? ''}
              disabled={!editable('mfa_required_from')}
              onChange={(event) => set('mfa_required_from', event.target.value || null)}
            />
          )}
        </SettingField>
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
        <CheckSetting
          {...setting('mfa_pause_tokens')}
          label={t('auth:settingsMfaPauseTokens')}
          hint={t('auth:settingsMfaPauseTokensHint')}
        />
{%- endif %}
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsDeletionLegend')} className="pt-3">
        <CheckSetting
          {...setting('self_deletion')}
          label={t('auth:settingsSelfDeletion')}
          hint={t('auth:settingsSelfDeletionHint')}
        />
        <NumberSetting {...setting('deletion_after_days')} label={t('auth:settingsDeletionDays')} range={[1, 365]} />
      </SettingsGroup>
{%- if cookiecutter.oauth_provider != "excluded" %}
      <SettingsGroup legend={t('auth:settingsProviderLegend')} className="pt-1">
        <ChoiceSetting
          {...setting('oauth_provider_mode')}
          label={t('auth:settingsProviderMode')}
          choices={modes}
          className="w-fit"
        />
      </SettingsGroup>
{%- endif %}
      <SettingsGroup legend={t('auth:settingsAppSessionLegend')} className="pt-1">
        <NumberSetting
          {...setting('app_session_days')}
          label={t('auth:settingsAppSessionDays')}
          hint={t('auth:settingsAppSessionDaysHint')}
          range={[0, 3650]}
        />
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsLanguagesLegend')} className="gap-2">
        <span className="text-muted-foreground">{t('auth:settingsLanguagesHint')}</span>
        {settings.languages.map((code) => (
          <label key={code} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={values.offered_languages.includes(code)}
              disabled={code === DEFAULT_LANGUAGE || !editable('offered_languages')}
              onChange={(event) => toggleLanguage(code, event.target.checked)}
            />
            <span>{languageName(code)}</span>
          </label>
        ))}
        {fixed.offered_languages !== null && (
          <span className="text-xs text-muted-foreground">{t('auth:settingsFixed')}</span>
        )}
      </SettingsGroup>
{%- if cookiecutter.profile_photo != "excluded" %}
      <SettingsGroup legend={t('auth:settingsPhotoLegend')}>
        <CheckSetting
          {...setting('profile_photo')}
          label={t('auth:settingsPhoto')}
          hint={t('auth:settingsPhotoHint')}
        />
      </SettingsGroup>
{%- endif %}
      <SettingsGroup legend={t('auth:settingsInactiveLegend')}>
        <CheckSetting
          {...setting('delete_inactive')}
          label={t('auth:settingsInactive')}
          hint={t('auth:settingsInactiveHint')}
        />
        <NumberSetting
          {...setting('inactive_after_days')}
          label={t('auth:settingsInactiveAfter')}
          hint={t('auth:settingsInactiveAfterHint')}
          range={[90, 3650]}
        />
        <NumberSetting
          {...setting('inactive_warning_days')}
          label={t('auth:settingsInactiveWarning')}
          hint={t('auth:settingsInactiveWarningHint')}
          range={[7, 89]}
        />
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsAgeLegend')}>
        <NumberSetting
          {...setting('minimum_age')}
          label={t('auth:settingsMinimumAge')}
          hint={t('auth:settingsMinimumAgeHint')}
          range={[0, 25]}
        />
        <CheckSetting
          {...setting('store_age_check')}
          label={t('auth:settingsStoreAge')}
          hint={t('auth:settingsStoreAgeHint')}
        />
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsTemporaryLegend')}>
        <CheckSetting
          {...setting('refuse_temporary_emails')}
          label={t('auth:settingsTemporary')}
          hint={t('auth:settingsTemporaryHint')}
        />
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsBouncesLegend')}>
        <NumberSetting
          {...setting('unclear_bounces')}
          label={t('auth:settingsUnclearBounces')}
          hint={t('auth:settingsUnclearBouncesHint')}
          range={[1, 20]}
        />
      </SettingsGroup>
{%- if cookiecutter.data_export != "excluded" %}
      <SettingsGroup legend={t('auth:settingsExportLegend')}>
        <CheckSetting
          {...setting('data_export')}
          label={t('auth:settingsExport')}
          hint={t('auth:settingsExportHint')}
        />
        <NumberSetting
          {...setting('data_export_every_days')}
          label={t('auth:settingsExportEvery')}
          hint={t('auth:settingsExportEveryHint')}
          range={[0, 365]}
        />
        <NumberSetting
          {...setting('data_export_keep_days')}
          label={t('auth:settingsExportKeep')}
          hint={t('auth:settingsExportKeepHint')}
          range={[1, 90]}
        />
      </SettingsGroup>
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
      <SettingsGroup legend={t('auth:settingsPeopleExportLegend')}>
        <CheckSetting
          {...setting('people_export')}
          label={t('auth:settingsPeopleExport')}
          hint={t('auth:settingsPeopleExportHint')}
        />
      </SettingsGroup>
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
      <SettingsGroup legend={t('auth:settingsOfflineLegend')}>
        <CheckSetting {...setting('offline')} label={t('auth:settingsOffline')} hint={t('auth:settingsOfflineHint')} />
        <NumberSetting
          {...setting('offline_days')}
          label={t('auth:settingsOfflineDays')}
          hint={t('auth:settingsOfflineDaysHint')}
          range={[1, 90]}
        />
      </SettingsGroup>
{%- endif %}
      {mayChange && (
        <div className="flex justify-end border-t border-border px-4 py-3">
          <Button type="submit" disabled={isRunning || Object.keys(changes).length === 0}>
            {t('auth:settingsSave')}
          </Button>
        </div>
      )}
    </form>
  )
}
