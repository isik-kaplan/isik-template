'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useId, useState } from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { languageName } from '@/lib/languageName'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Settings = ApiType<'SiteSettings'>
type NameOf<Kind> = { [Name in keyof Switches]: Switches[Name] extends Kind ? Name : never }[keyof Switches]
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

const REQUIREMENTS: Requirement[] = ['off', 'superusers', 'staff', 'everyone']
{%- if cookiecutter.oauth_provider != "excluded" %}
const MODES: ProviderMode[] = ['off', 'approval', 'auto']
{%- endif %}
// The language everything falls back to: always offered.
const DEFAULT_LANGUAGE = 'en'
const SELECT = 'h-9 rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-50'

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
  const router = useRouter()
  const id = useId()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const fixed = settings.fixed as Record<keyof Switches, string | number | boolean | string[] | null>
  // The environment's value where it fixes one, else the site's own; no languages chosen yet is every one.
  const shown = Object.fromEntries(
    (Object.keys(fixed) as (keyof Switches)[]).map((name) => [
      name,
      fixed[name] ?? settings[name] ?? settings.languages,
    ])
  ) as unknown as Switches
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

  const save = useResumableAct(
    'site-switches:save',
    ({
      changes,
      version,
    }: {
      changes: Partial<Switches> & { mail_the_people_signed_out: false }
      version: string | null
    }) =>
      submit(
        (headers) => createApi(apiOrigin()).updateSiteSettings(changes, { ...headers, ...saving.headerFor(changes) }),
        {
          success: t('auth:settingsSavedPlain'),
          failure: t('auth:settingsSaveError'),
          etag: version,
          onStale: () => router.refresh(),
          onSuccess: () => {
            saving.used()
            router.refresh()
          },
        }
      )
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await save({ changes: { ...changes, mail_the_people_signed_out: false }, version: etag })
  }

  const toggleLanguage = (code: string, on: boolean) =>
    set(
      'offered_languages',
      settings.languages.filter((each) => (each === code ? on : values.offered_languages.includes(each)))
    )

  const fixedNote = (name: keyof Switches) =>
    fixed[name] !== null && <span className="text-xs text-muted-foreground">{t('auth:settingsFixed')}</span>
  const switchFor = (name: NameOf<boolean>, label: string, hint: string) => (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        className="mt-1"
        checked={values[name]}
        disabled={!editable(name)}
        onChange={(event) => set(name, event.target.checked)}
      />
      <span className="flex flex-col">
        <span>{label}</span>
        <span className="text-muted-foreground">{hint}</span>
        {fixedNote(name)}
      </span>
    </label>
  )
  const numberFor = (name: NameOf<number>, label: string, hint: string, [min, max]: [number, number]) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <Input
        id={`${id}-${name}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        className="w-24"
        value={values[name]}
        disabled={!editable(name)}
        onChange={(event) => set(name, Number(event.target.value))}
      />
      <span className="text-muted-foreground">{hint}</span>
      {fixedNote(name)}
    </div>
  )

  return (
    <form method="post" onSubmit={handleSubmit}>
      <fieldset className="flex flex-col gap-3 p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsMfaLegend')}</legend>
        <div className="clear-left flex flex-col gap-1">
          {/* A rule of the project's own is no control, so its caption names it rather than labelling it. */}
          {REQUIREMENTS.includes(values.mfa_required) ? (
            <label htmlFor={`${id}-mfa`}>{t('auth:settingsMfaRequired')}</label>
          ) : (
            <span id={`${id}-mfa-caption`}>{t('auth:settingsMfaRequired')}</span>
          )}
          {REQUIREMENTS.includes(values.mfa_required) ? (
            <select
              id={`${id}-mfa`}
              className={SELECT}
              value={values.mfa_required}
              disabled={!editable('mfa_required')}
              onChange={(event) => set('mfa_required', event.target.value as Requirement)}
            >
              {REQUIREMENTS.map((choice) => (
                <option key={choice} value={choice}>
                  {requirements[choice]}
                </option>
              ))}
            </select>
          ) : (
            // A rule of the project's own, named by its dotted path.
            <code aria-labelledby={`${id}-mfa-caption`} className="font-mono text-xs">
              {values.mfa_required}
            </code>
          )}
          {fixedNote('mfa_required')}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-from`}>{t('auth:settingsMfaFrom')}</label>
          <Input
            id={`${id}-from`}
            type="date"
            className="w-fit"
            value={values.mfa_required_from ?? ''}
            disabled={!editable('mfa_required_from')}
            onChange={(event) => set('mfa_required_from', event.target.value || null)}
          />
          <span className="text-muted-foreground">{t('auth:settingsMfaFromHint')}</span>
          {fixedNote('mfa_required_from')}
        </div>
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={values.mfa_pause_tokens}
            disabled={!editable('mfa_pause_tokens')}
            onChange={(event) => set('mfa_pause_tokens', event.target.checked)}
          />
          <span className="flex flex-col">
            <span>{t('auth:settingsMfaPauseTokens')}</span>
            <span className="text-muted-foreground">{t('auth:settingsMfaPauseTokensHint')}</span>
            {fixedNote('mfa_pause_tokens')}
          </span>
        </label>
{%- endif %}
      </fieldset>
      <fieldset className="flex flex-col gap-3 border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsDeletionLegend')}</legend>
        <label className="clear-left flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={values.self_deletion}
            disabled={!editable('self_deletion')}
            onChange={(event) => set('self_deletion', event.target.checked)}
          />
          <span className="flex flex-col">
            <span>{t('auth:settingsSelfDeletion')}</span>
            <span className="text-muted-foreground">{t('auth:settingsSelfDeletionHint')}</span>
            {fixedNote('self_deletion')}
          </span>
        </label>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-days`}>{t('auth:settingsDeletionDays')}</label>
          <Input
            id={`${id}-days`}
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            className="w-24"
            value={values.deletion_after_days}
            disabled={!editable('deletion_after_days')}
            onChange={(event) => set('deletion_after_days', Number(event.target.value))}
          />
          {fixedNote('deletion_after_days')}
        </div>
      </fieldset>
{%- if cookiecutter.oauth_provider != "excluded" %}
      <fieldset className="flex flex-col gap-1 border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsProviderLegend')}</legend>
        <label htmlFor={`${id}-provider`} className="clear-left">
          {t('auth:settingsProviderMode')}
        </label>
        <select
          id={`${id}-provider`}
          className={`${SELECT} w-fit`}
          value={values.oauth_provider_mode}
          disabled={!editable('oauth_provider_mode')}
          onChange={(event) => set('oauth_provider_mode', event.target.value as ProviderMode)}
        >
          {MODES.map((choice) => (
            <option key={choice} value={choice}>
              {modes[choice]}
            </option>
          ))}
        </select>
        {fixedNote('oauth_provider_mode')}
      </fieldset>
{%- endif %}
      <fieldset className="flex flex-col gap-1 border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsAppSessionLegend')}</legend>
        <label htmlFor={`${id}-app-days`} className="clear-left">
          {t('auth:settingsAppSessionDays')}
        </label>
        <Input
          id={`${id}-app-days`}
          type="number"
          inputMode="numeric"
          min={0}
          max={3650}
          className="w-24"
          value={values.app_session_days}
          disabled={!editable('app_session_days')}
          onChange={(event) => set('app_session_days', Number(event.target.value))}
        />
        <span className="text-muted-foreground">{t('auth:settingsAppSessionDaysHint')}</span>
        {fixedNote('app_session_days')}
      </fieldset>
      <fieldset className="flex flex-col gap-2 border-t border-border p-4 text-sm">
        <legend className="float-left mb-1 w-full font-medium">{t('auth:settingsLanguagesLegend')}</legend>
        <span className="clear-left text-muted-foreground">{t('auth:settingsLanguagesHint')}</span>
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
        {fixedNote('offered_languages')}
      </fieldset>
{%- if cookiecutter.profile_photo != "excluded" %}
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsPhotoLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('profile_photo', t('auth:settingsPhoto'), t('auth:settingsPhotoHint'))}
        </div>
      </fieldset>
{%- endif %}
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsInactiveLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('delete_inactive', t('auth:settingsInactive'), t('auth:settingsInactiveHint'))}
          {numberFor(
            'inactive_after_days',
            t('auth:settingsInactiveAfter'),
            t('auth:settingsInactiveAfterHint'),
            [90, 3650]
          )}
          {numberFor(
            'inactive_warning_days',
            t('auth:settingsInactiveWarning'),
            t('auth:settingsInactiveWarningHint'),
            [7, 89]
          )}
        </div>
      </fieldset>
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsAgeLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {numberFor('minimum_age', t('auth:settingsMinimumAge'), t('auth:settingsMinimumAgeHint'), [0, 25])}
          {switchFor('store_age_check', t('auth:settingsStoreAge'), t('auth:settingsStoreAgeHint'))}
        </div>
      </fieldset>
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsTemporaryLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('refuse_temporary_emails', t('auth:settingsTemporary'), t('auth:settingsTemporaryHint'))}
        </div>
      </fieldset>
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsBouncesLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {numberFor(
            'unclear_bounces',
            t('auth:settingsUnclearBounces'),
            t('auth:settingsUnclearBouncesHint'),
            [1, 20]
          )}
        </div>
      </fieldset>
{%- if cookiecutter.data_export != "excluded" %}
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsExportLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('data_export', t('auth:settingsExport'), t('auth:settingsExportHint'))}
          {numberFor(
            'data_export_every_days',
            t('auth:settingsExportEvery'),
            t('auth:settingsExportEveryHint'),
            [0, 365]
          )}
          {numberFor('data_export_keep_days', t('auth:settingsExportKeep'), t('auth:settingsExportKeepHint'), [1, 90])}
        </div>
      </fieldset>
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsPeopleExportLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('people_export', t('auth:settingsPeopleExport'), t('auth:settingsPeopleExportHint'))}
        </div>
      </fieldset>
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
      <fieldset className="border-t border-border p-4 text-sm">
        <legend className="float-left mb-3 w-full font-medium">{t('auth:settingsOfflineLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {switchFor('offline', t('auth:settingsOffline'), t('auth:settingsOfflineHint'))}
          {numberFor('offline_days', t('auth:settingsOfflineDays'), t('auth:settingsOfflineDaysHint'), [1, 90])}
        </div>
      </fieldset>
{%- endif %}
      {mayChange && (
        <div className="flex justify-end border-t border-border px-4 py-3">
          <Button type="submit" disabled={isSubmitting || Object.keys(changes).length === 0}>
            {t('auth:settingsSave')}
          </Button>
        </div>
      )}
    </form>
  )
}
