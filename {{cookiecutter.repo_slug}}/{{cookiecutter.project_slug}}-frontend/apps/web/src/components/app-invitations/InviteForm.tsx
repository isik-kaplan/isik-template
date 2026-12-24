'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { type Scope, ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import type { RemoteOption } from '@/components/app/RemoteCombobox'
import { RemoteMultiPicker } from '@/components/app/RemoteMultiPicker'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'
import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { UnsentInvitation } from './UnsentInvitation'
import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

type Asked = ApiType<'IssueDirectInvitationRequest'>
type Flag = 'grants_is_staff' | 'grants_is_superuser'

/** Invites somebody by email with what they may do once in; the backend refuses more than the inviter may grant. Where no
 *  mail is sent, the link is shown here, once, instead of going on to the list. */
export function InviteForm({ permissions }: { permissions: Scope[] }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const inviting = useIdempotencyKey()
  const [email, setEmail] = useState('')
  const [expires, setExpires] = useState('')
  const [strict, setStrict] = useState(true)
  const [flags, setFlags] = useState<Record<Flag, boolean>>({ grants_is_staff: false, grants_is_superuser: false })
  const [granted, setGranted] = useState<string[]>([])
  const [groups, setGroups] = useState<RemoteOption[]>([])
  const [unsent, setUnsent] = useState<{ email: string; link: string } | null>(null)

  // As shown and sent: a superuser is staff too, since the admin lets either in.
  const shown = { ...flags, grants_is_staff: flags.grants_is_staff || flags.grants_is_superuser }

  // Spelled out because i18next-parser only finds a literal key.
  const labels: Record<Flag, string> = {
    grants_is_staff: t('auth:peopleIsStaff'),
    grants_is_superuser: t('auth:peopleIsSuperuser'),
  }

  const pickLabels = {
    placeholder: t('auth:adminPickPlaceholder'),
    searching: t('auth:adminPickSearching'),
    empty: t('auth:adminPickEmpty'),
    more: t('auth:adminPickMore'),
  }

  // Resumes on the way back from proving who's sending it, with what was asked then.
  const send = useResumableAct('invitations:send', async (asked: Asked) => {
    await submit(() => createApi(apiOrigin()).invite(asked, inviting.keyFor(asked)), {
      failure: t('auth:invitationSendError'),
      leavesOnSuccess: true,
      onSuccess: ({ data }) => {
        inviting.used()
        // Answered only while mail goes to the backend's console, so nobody was told of it.
        if (data?.link) return setUnsent({ email: asked.email, link: data.link })
        toast.success(t('auth:invitationSent', { email: asked.email }))
        router.push('/invitations')
      },
    })
  })

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const asked: Asked = {
      email,
      strict_to_email: strict,
      // The end of the day picked, in the inviter's own time.
      expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      ...shown,
      grants_permissions: granted as NonNullable<Asked['grants_permissions']>,
      grants_groups: groups.map((group) => group.value),
    }
    await send(asked)
  }

  if (unsent) return <UnsentInvitation {...unsent} />

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation_email">{t('auth:invitationEmailLabel')}</Label>
        <Input
          id="invitation_email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label className="flex items-center gap-3 text-sm">
          <Switch name="strict_to_email" checked={strict} onChange={(event) => setStrict(event.target.checked)} />
          {t('auth:invitationStrictLabel')}
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invitation_expires">{t('auth:invitationExpiresLabel')}</Label>
        <Input
          id="invitation_expires"
          name="expires_at"
          type="date"
          value={expires}
          onChange={(event) => setExpires(event.target.value)}
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('auth:invitationAccessLegend')}</legend>
        {(Object.keys(labels) as Flag[]).map((flag) => (
          <label key={flag} className="flex items-center gap-3 text-sm">
            <Switch
              name={flag}
              checked={shown[flag]}
              // Staff comes with superuser, so it can't be turned off while that is on.
              disabled={flag === 'grants_is_staff' && flags.grants_is_superuser}
              onChange={(event) => setFlags((current) => ({ ...current, [flag]: event.target.checked }))}
            />
            {labels[flag]}
          </label>
        ))}
      </fieldset>
      {/* Kept as picked while superuser is on, and back in reach when it goes off. */}
      <fieldset disabled={flags.grants_is_superuser} className="flex flex-col gap-4 disabled:opacity-60">
        {flags.grants_is_superuser && (
          <p className="text-sm text-muted-foreground">{t('auth:peopleSuperuserHasAll')}</p>
        )}
        <ScopeChecklist
          legend={t('auth:peoplePermissionsLegend')}
          scopes={permissions}
          value={granted}
          onChange={setGranted}
        />
        <RemoteMultiPicker
          label={t('auth:peopleGroupsLegend')}
          chosen={groups}
          onChange={setGroups}
          search={REMOTE_SOURCES.groups}
          addLabel={t('auth:peopleGroupsAdd')}
          removeLabel={(name) => t('auth:peopleGroupsRemove', { name })}
          labels={pickLabels}
        />
      </fieldset>
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:invitationSend')}
      </Button>
    </form>
  )
}
