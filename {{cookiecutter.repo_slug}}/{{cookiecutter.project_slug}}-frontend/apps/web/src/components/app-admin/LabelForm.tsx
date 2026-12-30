'use client'

import { useState } from 'react'

import { LinesField, RecordForm, TextField } from '@/components/app/fields'

import { useClientTranslation } from '@/i18n/client'
import { useRecord } from '@/lib/useRecord'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Changes = { name: string; slug: string; reason: string }

const slugOf = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)

/** What a label reads as, what code calls it and why an account gets it; with `label`, changes and deletes that one,
 *  against `etag`. */
export function LabelForm({ label, etag = null }: { label?: ApiType<'Label'>; etag?: string | null }) {
  const { t } = useClientTranslation(['auth'])
  const [name, setName] = useState(label?.name ?? '')
  // A new label's follows its name until somebody types one.
  const [typed, setTyped] = useState(label?.slug)
  const [reason, setReason] = useState(label?.reason ?? '')
  const slug = typed ?? slugOf(name)
  const changes: Changes = { name, slug, reason }
  const record = useRecord(label, etag, {
    name: 'labels',
    path: '/labels',
    create: (api, asked: Changes, { key }) => api.createLabel(asked, key),
    update: (api, id, asked, { headers }) => api.updateLabel(id, asked, headers),
    remove: (api, id, { headers }) => api.deleteLabel(id, headers),
    said: {
      saved: t('auth:labelSaved'),
      saveError: t('auth:labelSaveError'),
      deleted: t('auth:labelDeleted'),
      deleteError: t('auth:labelDeleteError'),
    },
  })

  return (
    <RecordForm
      record={record}
      changes={changes}
      saveLabel={label ? t('auth:labelSave') : t('auth:labelCreate')}
      deleteLabel={t('auth:labelDelete')}
      deleteTitle={t('auth:recordDeleteTitle', { name: label?.name })}
      deleteHint={t('auth:labelDeleteHint')}
    >
      <TextField
        id="label_name"
        name="name"
        label={t('auth:labelNameLabel')}
        required
        maxLength={100}
        value={name}
        onValue={setName}
      />
      <TextField
        id="label_slug"
        name="slug"
        label={t('auth:labelSlugLabel')}
        hint={t('auth:labelSlugHint')}
        required
        maxLength={50}
        value={slug}
        onValue={setTyped}
      />
      <LinesField
        id="label_reason"
        name="reason"
        label={t('auth:labelReasonLabel')}
        hint={t('auth:labelReasonHint')}
        rows={3}
        maxLength={1000}
        value={reason}
        onValue={setReason}
      />
    </RecordForm>
  )
}
