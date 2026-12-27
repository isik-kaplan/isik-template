'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Unfold } from '@/components/app/Unfold'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { settingOriginLabel, settingValueText } from '@/lib/featureGrants'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Setting = ApiType<'FeatureSetting'>

/** The typed value a form field holds, read as the setting's current value is typed: a switch, a number or text. */
export function valueFrom(current: unknown, text: string): unknown {
  if (typeof current === 'boolean') return text === 'true'
  if (typeof current === 'number') return Number(text)
  return text
}

function ForceForm({ holder, setting }: { holder: string; setting: Setting }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const forcing = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(settingValueText(setting.value))
  const [reason, setReason] = useState('')
  const field = `force_${setting.name}`
  // Resumes on the way back from proving who's forcing it, with what was asked then: the setting is in it.
  const forceIt = useResumableAct(
    'feature-settings:force',
    (data: Parameters<ReturnType<typeof createApi>['forceFeatureSetting']>[0]) =>
      submit(() => createApi(apiOrigin()).forceFeatureSetting(data, forcing.keyFor(data)), {
        success: t('auth:personSettingChanged'),
        failure: t('auth:personSettingError'),
        onSuccess: () => {
          forcing.used()
          setOpen(false)
          router.refresh()
        },
      })
  )
  const force = () => forceIt({ holder, name: setting.name, value: valueFrom(setting.value, value), reason })
  return (
    <Unfold
      label={t('auth:personSettingForce')}
      title={t('auth:personSettingForceTitle', { setting: setting.label })}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isSubmitting} onClick={force}>
          {t('auth:personSettingForce')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${field}_value`}>{t('auth:personSettingValueLabel')}</Label>
          {typeof setting.value === 'boolean' ? (
            <select
              id={`${field}_value`}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className="h-9 border border-input bg-transparent px-2 text-sm"
            >
              <option value="true">{t('auth:personSettingYes')}</option>
              <option value="false">{t('auth:personSettingNo')}</option>
            </select>
          ) : (
            <Input
              id={`${field}_value`}
              type={typeof setting.value === 'number' ? 'number' : 'text'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </div>
        <div className="flex min-w-64 grow flex-col gap-2">
          <Label htmlFor={`${field}_reason`}>{t('auth:personSettingReasonLabel')}</Label>
          <Input id={`${field}_reason`} value={reason} onChange={(event) => setReason(event.target.value)} />
        </div>
      </div>
    </Unfold>
  )
}

/** A person's settings as they stand, and - for holders of `features:grant:feature` - forcing one, with a reason
 *  they're shown, and releasing a forced one. */
export function PersonSettings({
  holder,
  settings,
  mayForce,
}: {
  holder: string
  settings: Setting[]
  mayForce: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const releasing = useIdempotencyKey()
  const releaseIt = useResumableAct(
    'feature-settings:release',
    (data: Parameters<ReturnType<typeof createApi>['releaseFeatureSetting']>[0]) =>
      submit(() => createApi(apiOrigin()).releaseFeatureSetting(data, releasing.keyFor(data)), {
        success: t('auth:personSettingChanged'),
        failure: t('auth:personSettingError'),
        onSuccess: () => {
          releasing.used()
          router.refresh()
        },
      })
  )
  const release = (name: string) => releaseIt({ holder, name })

  return (
    <SettingsPanel title={t('auth:personSettingsTitle')} description={t('auth:personSettingsHint')}>
      <SettingsRows>
        {settings.map((setting) => (
          <SettingsRow
            key={setting.name}
            label={setting.label}
            badges={
              <Badge variant={setting.origin === 'forced' ? 'secondary' : 'outline'}>
                {settingOriginLabel(setting.origin, t)}
              </Badge>
            }
            description={
              setting.origin === 'forced' && setting.reason
                ? t('auth:personSettingForcedBecause', { reason: setting.reason })
                : setting.description
            }
          >
            {typeof setting.value === 'boolean' ? (
              <span>{setting.value ? t('auth:personSettingYes') : t('auth:personSettingNo')}</span>
            ) : (
              <span className="font-mono">{settingValueText(setting.value)}</span>
            )}
            {mayForce &&
              (setting.origin === 'forced' ? (
                <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => release(setting.name)}>
                  {t('auth:personSettingRelease')}
                </Button>
              ) : (
                <ForceForm holder={holder} setting={setting} />
              ))}
          </SettingsRow>
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
