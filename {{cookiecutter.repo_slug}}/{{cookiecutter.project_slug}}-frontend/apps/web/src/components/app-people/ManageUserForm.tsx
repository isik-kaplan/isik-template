'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { type Scope, ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { REMOTE_SOURCES } from '@/components/app/Filters/RemoteFilter'
import type { RemoteOption } from '@/components/app/RemoteCombobox'
import { RemoteMultiPicker } from '@/components/app/RemoteMultiPicker'
import { Button } from '@/components/base/button'
import { Switch } from '@/components/base/switch'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
{% if cookiecutter.offline != "excluded" -%}
import { personLabel } from '@/lib/names'
{% endif -%}
import { useResumableAct } from '@/lib/pendingAct'
{%- if cookiecutter.offline != "excluded" %}
import { useStaffEdit } from '@/lib/useStaffEdit'
{%- else %}
import { useAPISubmit } from '@/lib/submit'
{%- endif %}

import type { ApiType, VersionedHeaders } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type ManagedUser = ApiType<'ManagedUser'>
type Flag = 'is_active' | 'is_staff' | 'is_superuser'
type Access = Record<Flag, boolean> & {
  permissions: NonNullable<ManagedUser['permissions']>
  groups: string[]
}
type Changes = Partial<Access> & { labels: string[] }

/** Whether somebody may sign in, their rank and grants; the backend decides what the editor may change. */
export function ManageUserForm({
  user,
  etag,
  permissions,
  groups = [],
  mayLabel = false,
}: {
  user: ManagedUser
  // The read's ETag header: the version this form was opened on.
  etag: string | null
  permissions: Scope[]
  // The groups they are in now, named; more are found by searching.
  groups?: RemoteOption[]
  // Whether there are labels to put on them.
  mayLabel?: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
{%- if cookiecutter.offline != "excluded" %}
  const { isSubmitting, submit, save: saveOrLeave } = useStaffEdit([{ model: 'users', id: user.id }], router.refresh)
{%- else %}
  const { isSubmitting, submit } = useAPISubmit()
{%- endif %}
  const saving = useIdempotencyKey()
  const [flags, setFlags] = useState<Record<Flag, boolean>>({
    is_active: user.is_active ?? true,
    is_staff: user.is_staff ?? false,
    is_superuser: user.is_superuser ?? false,
  })
  const [granted, setGranted] = useState<string[]>(user.permissions ?? [])
  const [memberOf, setMemberOf] = useState<RemoteOption[]>(groups)
  const [labelled, setLabelled] = useState<RemoteOption[]>(
    user.labellings.map((each) => ({ value: each.label, label: each.name }))
  )

  // As shown and sent: a superuser is staff too, since the admin lets either in.
  const shown = { ...flags, is_staff: flags.is_staff || flags.is_superuser }
  const access: Access = {
    ...shown,
    permissions: granted as Access['permissions'],
    groups: memberOf.map((group) => group.value),
  }
  const [opened] = useState(() => JSON.stringify(access))

  // Spelled out because i18next-parser only finds a literal key.
  const labels: Record<Flag, string> = {
    is_active: t('auth:peopleIsActive'),
    is_staff: t('auth:peopleIsStaff'),
    is_superuser: t('auth:peopleIsSuperuser'),
  }

  const pickLabels = {
    placeholder: t('auth:adminPickPlaceholder'),
    searching: t('auth:adminPickSearching'),
    empty: t('auth:adminPickEmpty'),
    more: t('auth:adminPickMore'),
  }

  // Resumes on the way back from proving who's changing them, against the version shown when it was asked.
  const save = useResumableAct('people:save', ({ changes, version }: { changes: Changes; version: string | null }) => {
    const send = (headers: VersionedHeaders) =>
      createApi(apiOrigin()).updateUser(user.id, changes, { ...headers, ...saving.headerFor(changes) })
    const said = {
      success: t('auth:peopleSaved'),
      failure: t('auth:peopleSaveError'),
      etag: version,
      // Somebody else changed them since this page loaded: shown as they are now, to decide again.
      onStale: () => router.refresh(),
      onSuccess: () => {
        saving.used()
        router.refresh()
      },
    }
{%- if cookiecutter.offline != "excluded" %}
    // Labels alone may wait for internet; what somebody may do never does.
    if (Object.keys(changes).length === 1) {
      const names = labelled.map(({ label }) => label).join(', ')
      const label = t('auth:offlineChangeLabels', { name: personLabel(user), labels: names })
      return saveOrLeave({ model: 'users', id: user.id, changes, row: user, etag: version, label }, send, said)
    }
{%- endif %}
    return submit(send, said)
  })

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const labels = labelled.map((label) => label.value)
    // Labels alone need no fresh proof of who's acting, which naming somebody's access asks for.
    await save({ changes: JSON.stringify(access) === opened ? { labels } : { ...access, labels }, version: etag })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('auth:peopleAccessLegend')}</legend>
        {(Object.keys(labels) as Flag[]).map((flag) => (
          <label key={flag} className="flex items-center gap-3 text-sm">
            <Switch
              name={flag}
              checked={shown[flag]}
              // Staff comes with superuser, so it can't be turned off while that is on.
              disabled={flag === 'is_staff' && flags.is_superuser}
              onChange={(event) => setFlags((current) => ({ ...current, [flag]: event.target.checked }))}
            />
            {labels[flag]}
          </label>
        ))}
      </fieldset>
      {/* Kept as they are while superuser is on, and back in reach when it goes off. */}
      <fieldset disabled={flags.is_superuser} className="flex flex-col gap-4 disabled:opacity-60">
        {flags.is_superuser && <p className="text-sm text-muted-foreground">{t('auth:peopleSuperuserHasAll')}</p>}
        <ScopeChecklist
          legend={t('auth:peoplePermissionsLegend')}
          scopes={permissions}
          value={granted}
          onChange={setGranted}
        />
        <RemoteMultiPicker
          label={t('auth:peopleGroupsLegend')}
          chosen={memberOf}
          onChange={setMemberOf}
          search={REMOTE_SOURCES.groups}
          addLabel={t('auth:peopleGroupsAdd')}
          removeLabel={(name) => t('auth:peopleGroupsRemove', { name })}
          labels={pickLabels}
        />
      </fieldset>
      {mayLabel && (
        <RemoteMultiPicker
          label={t('auth:adminLabels')}
          chosen={labelled}
          onChange={setLabelled}
          search={REMOTE_SOURCES.labels}
          addLabel={t('auth:peopleLabelsAdd')}
          removeLabel={(name) => t('auth:peopleLabelsRemove', { name })}
          labels={pickLabels}
        />
      )}
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:peopleSave')}
      </Button>
    </form>
  )
}
