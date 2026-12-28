'use client'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Unfold } from '@/components/app/Unfold'
import { ChoiceField, TextField } from '@/components/app/fields'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { settingOriginLabel, settingValueText } from '@/lib/featureGrants'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Setting = ApiType<'FeatureSetting'>

/** The typed value a form field holds, read as the setting's current value is typed: a switch, a number or text. */
export function valueFrom(current: unknown, text: string): unknown {
  if (typeof current === 'boolean') return text === 'true'
  if (typeof current === 'number') return Number(text)
  return text
}

function ForceForm({ holder, setting }: { holder: string; setting: Setting }) {
  const { t } = useClientTranslation(['auth'])
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(settingValueText(setting.value))
  const [reason, setReason] = useState('')
  const field = `force_${setting.name}`
  const { run, isRunning } = usePageAct(
    'feature-settings:force',
    (api, asked: { holder: string; name: string; value: unknown; reason: string }, { key }) =>
      api.forceFeatureSetting(asked, key),
    {
      said: () => ({ done: t('auth:personSettingChanged'), failed: t('auth:personSettingError') }),
      onDone: () => setOpen(false),
    }
  )
  const force = () => run({ holder, name: setting.name, value: valueFrom(setting.value, value), reason })
  return (
    <Unfold
      label={t('auth:personSettingForce')}
      title={t('auth:personSettingForceTitle', { setting: setting.label })}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isRunning} onClick={force}>
          {t('auth:personSettingForce')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end gap-4">
        {typeof setting.value === 'boolean' ? (
          <ChoiceField
            id={`${field}_value`}
            label={t('auth:personSettingValueLabel')}
            value={value}
            options={[
              { value: 'true', label: t('auth:personSettingYes') },
              { value: 'false', label: t('auth:personSettingNo') },
            ]}
            onValue={setValue}
          />
        ) : (
          <TextField
            id={`${field}_value`}
            label={t('auth:personSettingValueLabel')}
            type={typeof setting.value === 'number' ? 'number' : 'text'}
            value={value}
            onValue={setValue}
          />
        )}
        <TextField
          id={`${field}_reason`}
          label={t('auth:personSettingReasonLabel')}
          fieldClassName="min-w-64 grow"
          value={reason}
          onValue={setReason}
        />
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
  const { run: release, isRunning } = usePageAct(
    'feature-settings:release',
    (api, asked: { holder: string; name: string }, { key }) => api.releaseFeatureSetting(asked, key),
    { said: () => ({ done: t('auth:personSettingChanged'), failed: t('auth:personSettingError') }) }
  )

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
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isRunning}
                  onClick={() => release({ holder, name: setting.name })}
                >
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
