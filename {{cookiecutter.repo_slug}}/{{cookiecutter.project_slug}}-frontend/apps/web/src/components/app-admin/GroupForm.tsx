'use client'

import { useState } from 'react'

import { type Scope, ScopeChecklist } from '@/components/app-applications/ScopeChecklist'
import { RecordForm, TextField } from '@/components/app/fields'

import { useClientTranslation } from '@/i18n/client'
import { useRecord } from '@/lib/useRecord'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Group = ApiType<'Group'>
type Names = NonNullable<Group['permissions']>
type Changes = { name: string; permissions: Names }

/** A group's name and what it gives; with `group`, changes and deletes that one, against `etag`. */
export function GroupForm({
  group,
  etag = null,
  permissions,
}: {
  group?: Group
  // The read's ETag header: the version this form was opened on.
  etag?: string | null
  permissions: Scope[]
}) {
  const { t } = useClientTranslation(['auth'])
  const [name, setName] = useState(group?.name ?? '')
  const [given, setGiven] = useState<string[]>(group?.permissions ?? [])
  const changes: Changes = { name, permissions: given as Names }
  const record = useRecord(group, etag, {
    name: 'groups',
    path: '/groups',
    create: (api, asked: Changes, { key }) => api.createGroup(asked, key),
    update: (api, id, asked, { headers }) => api.updateGroup(id, asked, headers),
    remove: (api, id, { headers }) => api.deleteGroup(id, headers),
    made: ({ id }) => `/groups/${id}`,
    said: {
      saved: t('auth:groupSaved'),
      saveError: t('auth:groupSaveError'),
      deleted: t('auth:groupDeleted'),
      deleteError: t('auth:groupDeleteError'),
    },
  })

  return (
    <RecordForm
      record={record}
      changes={changes}
      saveLabel={group ? t('auth:groupSave') : t('auth:groupCreate')}
      deleteLabel={t('auth:groupDelete')}
      deleteTitle={t('auth:recordDeleteTitle', { name: group?.name })}
      deleteHint={t('auth:groupDeleteHint')}
    >
      <TextField id="group_name" name="name" label={t('auth:groupNameLabel')} value={name} onValue={setName} />
      <ScopeChecklist
        legend={t('auth:groupPermissionsLegend')}
        scopes={permissions}
        value={given}
        onChange={setGiven}
      />
    </RecordForm>
  )
}
