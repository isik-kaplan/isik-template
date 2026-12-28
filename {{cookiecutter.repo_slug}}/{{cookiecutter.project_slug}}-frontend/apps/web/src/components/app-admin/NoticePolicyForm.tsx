'use client'

import { useId, useState } from 'react'

import { type NoticeKind, policyLabel } from '@/components/app-admin/NoticeChannels'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Setting = ApiType<'ChannelSetting'>
type Policy = ApiType<'Policy'>

/** Who gets a kind on each channel its declaration lets staff change; the backend refuses any other. */
export function NoticePolicyForm({ kind }: { kind: NoticeKind }) {
  const { t } = useClientTranslation(['auth'])

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm text-muted-foreground">{t('auth:noticeChangeTitle')}</h2>
      <div className="divide-y divide-border border border-border">
        {kind.changeable.map((setting) => (
          // By its policy too: what was picked goes once what is saved has changed.
          <ChannelRow key={`${setting.channel}:${setting.policy}`} id={kind.id} setting={setting} />
        ))}
      </div>
    </section>
  )
}

function ChannelRow({ id, setting }: { id: string; setting: Setting }) {
  const { t } = useClientTranslation(['auth'])
  const field = useId()
  const [picked, setPicked] = useState<Policy>(setting.policy)
  // Spelled out: i18next-parser only finds a literal key.
  const effects: Record<Policy, string> = {
    mandatory: t('auth:noticeChangeMandatory'),
    default_on: t('auth:noticeChangeDefaultOn'),
    default_off: t('auth:noticeChangeDefaultOff'),
    never: t('auth:noticeChangeNever'),
  }
  const { run, isRunning } = usePageAct(
    'notices:set-policy',
    (api, asked: { id: string; channel: Setting['channel']; policy: Policy | null }, { key }) =>
      api.setNoticeChannelPolicy(asked.id, { channel: asked.channel, policy: asked.policy }, key),
    { said: () => ({ done: t('auth:noticeChangeSaved'), failed: t('auth:noticeChangeError') }) }
  )
  const save = (policy: Policy | null) => run({ id, channel: setting.channel, policy })

  return (
    <div className="flex flex-col gap-2 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={field} className="w-20">
          {setting.channel}
        </label>
        <select
          id={field}
          aria-describedby={`${field}-effect`}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-50"
          value={picked}
          disabled={isRunning}
          onChange={(event) => setPicked(event.target.value as Policy)}
        >
          {setting.allowed.map((policy) => (
            <option key={policy} value={policy}>
              {policyLabel(policy, t)}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={isRunning || picked === setting.policy} onClick={() => save(picked)}>
          {t('auth:noticeChangeSave')}
        </Button>
        {setting.policy !== setting.declared && (
          <Button variant="ghost" size="sm" disabled={isRunning} onClick={() => save(null)}>
            {t('auth:noticeChangeReset')}
          </Button>
        )}
      </div>
      <p id={`${field}-effect`} className="text-xs text-muted-foreground">
        {effects[picked]} {t('auth:noticeChangeDefault', { policy: policyLabel(setting.declared, t) })}
      </p>
    </div>
  )
}
