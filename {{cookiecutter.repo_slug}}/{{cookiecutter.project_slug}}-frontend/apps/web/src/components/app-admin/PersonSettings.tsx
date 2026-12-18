'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/base/dialog'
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

function ForceDialog({ holder, setting }: { holder: string; setting: Setting }) {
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t('auth:personSettingForce')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:personSettingForceTitle', { setting: setting.label })}</DialogTitle>
        </DialogHeader>
        <Label htmlFor={`${field}_value`}>{t('auth:personSettingValueLabel')}</Label>
        {typeof setting.value === 'boolean' ? (
          <select
            id={`${field}_value`}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 border border-input bg-transparent px-2 text-sm"
          >
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : (
          <Input
            id={`${field}_value`}
            type={typeof setting.value === 'number' ? 'number' : 'text'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        <Label htmlFor={`${field}_reason`}>{t('auth:personSettingReasonLabel')}</Label>
        <Input id={`${field}_reason`} value={reason} onChange={(event) => setReason(event.target.value)} />
        <DialogFooter>
          <Button disabled={isSubmitting} onClick={force}>
            {t('auth:personSettingForce')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
            <span className="font-mono">{settingValueText(setting.value)}</span>
            {mayForce &&
              (setting.origin === 'forced' ? (
                <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => release(setting.name)}>
                  {t('auth:personSettingRelease')}
                </Button>
              ) : (
                <ForceDialog holder={holder} setting={setting} />
              ))}
          </SettingsRow>
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
