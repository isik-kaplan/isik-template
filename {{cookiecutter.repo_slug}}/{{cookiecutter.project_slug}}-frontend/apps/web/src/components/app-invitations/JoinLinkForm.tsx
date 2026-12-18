'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Asked = ApiType<'PublicInvitationRequest'>

/** Makes a join link: a way to sign up and nothing more, until it runs out, lapses or is revoked. */
export function JoinLinkForm() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const making = useIdempotencyKey()
  const [label, setLabel] = useState('')
  const [expires, setExpires] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [namesIssuer, setNamesIssuer] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const asked: Asked = {
      label,
      expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      max_uses: maxUses ? Number(maxUses) : null,
      names_issuer: namesIssuer,
    }
    await submit(() => createApi(apiOrigin()).makeJoinLink(asked, making.keyFor(asked)), {
      success: t('auth:joinLinkMade'),
      failure: t('auth:joinLinkMakeError'),
      leavesOnSuccess: true,
      onSuccess: () => {
        making.used()
        router.push('/join-links')
      },
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="join_link_label">{t('auth:joinLinkLabelLabel')}</Label>
        <Input
          id="join_link_label"
          name="label"
          required
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="join_link_expires">{t('auth:invitationExpiresLabel')}</Label>
        <Input
          id="join_link_expires"
          name="expires_at"
          type="date"
          value={expires}
          onChange={(event) => setExpires(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="join_link_max_uses">{t('auth:joinLinkMaxUsesLabel')}</Label>
        <Input
          id="join_link_max_uses"
          name="max_uses"
          type="number"
          min={1}
          value={maxUses}
          onChange={(event) => setMaxUses(event.target.value)}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="names_issuer"
          checked={namesIssuer}
          onChange={(event) => setNamesIssuer(event.target.checked)}
        />
        {t('auth:joinLinkNamesIssuerLabel')}
      </label>
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:joinLinkMake')}
      </Button>
    </form>
  )
}
