'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { FIELD_CLASS } from '@/components/app-applications/fieldClass'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label as FieldLabel } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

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
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const [name, setName] = useState(label?.name ?? '')
  // A new label's follows its name until somebody types one.
  const [typed, setTyped] = useState(label?.slug)
  const [reason, setReason] = useState(label?.reason ?? '')
  const slug = typed ?? slugOf(name)
  const api = () => createApi(apiOrigin())

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const changes = { name, slug, reason }
    const settled = {
      success: t('auth:labelSaved'),
      failure: t('auth:labelSaveError'),
      leavesOnSuccess: !label,
      onStale: () => router.refresh(),
    }
    if (label) {
      await submit((headers) => api().updateLabel(label.id, changes, { ...headers, ...saving.headerFor(changes) }), {
        ...settled,
        etag,
        onSuccess: () => {
          saving.used()
          router.refresh()
        },
      })
    } else {
      await submit(() => api().createLabel(changes, saving.keyFor(changes)), {
        ...settled,
        onSuccess: () => {
          saving.used()
          router.push('/labels')
        },
      })
    }
  }

  const remove = (id: string) =>
    submit((headers) => api().deleteLabel(id, { ...headers, ...deleting.headerFor(null) }), {
      success: t('auth:labelDeleted'),
      failure: t('auth:labelDeleteError'),
      etag,
      leavesOnSuccess: true,
      onStale: () => router.refresh(),
      onSuccess: () => {
        deleting.used()
        router.push('/labels')
      },
    })

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="label_name">{t('auth:labelNameLabel')}</FieldLabel>
        <Input
          id="label_name"
          name="name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="label_slug">{t('auth:labelSlugLabel')}</FieldLabel>
        <Input
          id="label_slug"
          name="slug"
          required
          maxLength={50}
          aria-describedby="label_slug_hint"
          value={slug}
          onChange={(event) => setTyped(event.target.value)}
        />
        <p id="label_slug_hint" className="text-sm text-muted-foreground">
          {t('auth:labelSlugHint')}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="label_reason">{t('auth:labelReasonLabel')}</FieldLabel>
        <textarea
          id="label_reason"
          name="reason"
          rows={3}
          maxLength={1000}
          className={FIELD_CLASS}
          aria-describedby="label_reason_hint"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <p id="label_reason_hint" className="text-sm text-muted-foreground">
          {t('auth:labelReasonHint')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {label ? t('auth:labelSave') : t('auth:labelCreate')}
        </Button>
        {label && (
          <Button type="button" variant="destructive" disabled={isSubmitting} onClick={() => remove(label.id)}>
            {t('auth:labelDelete')}
          </Button>
        )}
      </div>
    </form>
  )
}
