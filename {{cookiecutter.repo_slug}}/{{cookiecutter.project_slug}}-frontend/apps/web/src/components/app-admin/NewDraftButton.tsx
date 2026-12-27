'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Unfold } from '@/components/app/Unfold'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Starts a draft of `document`, from a copy of `fromVersion`'s texts when there is one, and opens it. The draft takes
 *  `nextLabel`, or, where that is null, the label typed in. */
export function NewDraftButton({
  document,
  fromVersion,
  nextLabel,
}: {
  document: string
  fromVersion: string | null
  nextLabel: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const starting = useIdempotencyKey()
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [reaccept, setReaccept] = useState(true)
  const draft = {
    document,
    requires_reacceptance: reaccept,
    ...(fromVersion === null ? {} : { from_version: fromVersion }),
    ...(nextLabel === null ? { label: label.trim() } : {}),
  }

  return (
    <Unfold
      label={t('auth:documentsNewDraft')}
      title={t('auth:documentsNewDraft')}
      description={nextLabel === null ? undefined : t('auth:documentsNextLabel', { label: nextLabel })}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button
          disabled={isSubmitting || (nextLabel === null && !label.trim())}
          onClick={() =>
            submit(() => createApi(apiOrigin()).createDocumentVersion(draft, starting.keyFor(draft)), {
              success: t('auth:documentsCreated'),
              failure: t('auth:documentsCreateError'),
              leavesOnSuccess: true,
              onSuccess: ({ data }) => {
                starting.used()
                router.push(`/documents/${data.id}`)
              },
            })
          }
        >
          {t('auth:documentsStartDraft')}
        </Button>
      }
    >
      {nextLabel === null && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="draft_label">{t('auth:documentsLabelField')}</Label>
          <Input id="draft_label" value={label} onChange={(event) => setLabel(event.target.value)} />
          <p className="text-sm text-muted-foreground">{t('auth:documentsLabelHint')}</p>
        </div>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={reaccept}
          onChange={(event) => setReaccept(event.target.checked)}
        />
        {t('auth:documentsReacceptanceField')}
      </label>
    </Unfold>
  )
}
