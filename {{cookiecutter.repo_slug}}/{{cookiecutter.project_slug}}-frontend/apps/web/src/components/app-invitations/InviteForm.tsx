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

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Asked = ApiType<'IssueDirectInvitationRequest'>
type Flag = 'grants_is_staff' | 'grants_is_superuser'

/** Invites somebody by email with what they may do once in; the backend refuses more than the inviter may grant. */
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

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const asked: Asked = {
      email,
      strict_to_email: strict,
      // The end of the day picked, in the inviter's own time.
      expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      ...flags,
      grants_permissions: granted as NonNullable<Asked['grants_permissions']>,
      grants_groups: groups.map((group) => group.value),
    }
    await submit(() => createApi(apiOrigin()).invite(asked, inviting.keyFor(asked)), {
      success: t('auth:invitationSent', { email }),
      failure: t('auth:invitationSendError'),
      leavesOnSuccess: true,
      onSuccess: () => {
        inviting.used()
        router.push('/invitations')
      },
    })
  }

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
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="strict_to_email"
            checked={strict}
            onChange={(event) => setStrict(event.target.checked)}
          />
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
          <label key={flag} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={flag}
              checked={flags[flag]}
              onChange={(event) => setFlags((current) => ({ ...current, [flag]: event.target.checked }))}
            />
            {labels[flag]}
          </label>
        ))}
      </fieldset>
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
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:invitationSend')}
      </Button>
    </form>
  )
}
