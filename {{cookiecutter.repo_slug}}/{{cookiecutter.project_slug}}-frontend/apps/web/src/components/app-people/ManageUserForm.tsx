'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import type { Scope } from '@/components/app-applications/ScopeChecklist'
import { type Access, AccessFields, isStaff, pickerWords } from '@/components/app-people/AccessFields'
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
type Changes = Partial<Pick<ManagedUser, 'is_active' | 'is_staff' | 'is_superuser' | 'permissions' | 'groups'>> & {
  labels: string[]
}

const FLAGS = { staff: 'is_staff', superuser: 'is_superuser' }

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
  const [isActive, setIsActive] = useState(user.is_active ?? true)
  const [access, setAccess] = useState<Access>({
    ranks: { staff: user.is_staff ?? false, superuser: user.is_superuser ?? false },
    permissions: user.permissions ?? [],
    groups,
  })
  const [labelled, setLabelled] = useState<RemoteOption[]>(
    user.labellings.map((each) => ({ value: each.label, label: each.name }))
  )

  const allowed = {
    is_active: isActive,
    is_staff: isStaff(access),
    is_superuser: access.ranks.superuser,
    permissions: access.permissions as NonNullable<ManagedUser['permissions']>,
    groups: access.groups.map((group) => group.value),
  }
  const [opened] = useState(() => JSON.stringify(allowed))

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
    await save({ changes: JSON.stringify(allowed) === opened ? { labels } : { ...allowed, labels }, version: etag })
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <AccessFields
        legend={t('auth:peopleAccessLegend')}
        flags={FLAGS}
        scopes={permissions}
        access={access}
        onAccess={setAccess}
      >
        <label className="flex items-center gap-3 text-sm">
          <Switch name="is_active" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          {t('auth:peopleIsActive')}
        </label>
      </AccessFields>
      {mayLabel && (
        <RemoteMultiPicker
          label={t('auth:adminLabels')}
          chosen={labelled}
          onChange={setLabelled}
          search={REMOTE_SOURCES.labels}
          addLabel={t('auth:peopleLabelsAdd')}
          removeLabel={(name) => t('auth:peopleLabelsRemove', { name })}
          labels={pickerWords(t)}
        />
      )}
      <Button type="submit" className="self-start" disabled={isSubmitting}>
        {t('auth:peopleSave')}
      </Button>
    </form>
  )
}
