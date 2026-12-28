'use client'

import type React from 'react'
import { useState } from 'react'

import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'
import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'
import { endOfDay } from '@/lib/endOfDay'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Asked = ApiType<'PublicInvitationRequest'>

/** Makes a join link: a way to sign up and nothing more, until it runs out, lapses or is revoked. */
export function JoinLinkForm() {
  const { t } = useClientTranslation(['auth'])
  const [label, setLabel] = useState('')
  const [expires, setExpires] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [namesIssuer, setNamesIssuer] = useState(false)

  const { run, isRunning } = usePageAct(
    'join-links:make',
    (api, asked: Asked, { key }) => api.makeJoinLink(asked, key),
    {
      said: () => ({ done: t('auth:joinLinkMade'), failed: t('auth:joinLinkMakeError') }),
      leaves: true,
      next: () => '/join-links',
    }
  )

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void run({
      label,
      expires_at: endOfDay(expires),
      max_uses: maxUses ? Number(maxUses) : null,
      names_issuer: namesIssuer,
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <TextField
        id="join_link_label"
        name="label"
        label={t('auth:joinLinkLabelLabel')}
        required
        value={label}
        onValue={setLabel}
      />
      <TextField
        id="join_link_expires"
        name="expires_at"
        type="date"
        label={t('auth:invitationExpiresLabel')}
        value={expires}
        onValue={setExpires}
      />
      <TextField
        id="join_link_max_uses"
        name="max_uses"
        type="number"
        min={1}
        label={t('auth:joinLinkMaxUsesLabel')}
        value={maxUses}
        onValue={setMaxUses}
      />
      <label className="flex items-center gap-3 text-sm">
        <Switch name="names_issuer" checked={namesIssuer} onChange={(event) => setNamesIssuer(event.target.checked)} />
        {t('auth:joinLinkNamesIssuerLabel')}
      </label>
      <Button type="submit" className="self-start" disabled={isRunning}>
        {t('auth:joinLinkMake')}
      </Button>
    </form>
  )
}
