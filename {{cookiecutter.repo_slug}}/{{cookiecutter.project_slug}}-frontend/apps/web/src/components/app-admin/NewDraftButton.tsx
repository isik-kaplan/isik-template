'use client'

import { useState } from 'react'

import { Unfold } from '@/components/app/Unfold'
import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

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
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [reaccept, setReaccept] = useState(true)
  const draft = {
    document,
    requires_reacceptance: reaccept,
    ...(fromVersion === null ? {} : { from_version: fromVersion }),
    ...(nextLabel === null ? { label: label.trim() } : {}),
  }
  const { run, isRunning } = usePageAct(
    'documents:draft',
    (api, asked: typeof draft, { key }) => api.createDocumentVersion(asked, key),
    {
      said: () => ({ done: t('auth:documentsCreated'), failed: t('auth:documentsCreateError') }),
      leaves: true,
      next: (_, { id }) => `/documents/${id}`,
    }
  )

  return (
    <Unfold
      label={t('auth:documentsNewDraft')}
      title={t('auth:documentsNewDraft')}
      description={nextLabel === null ? undefined : t('auth:documentsNextLabel', { label: nextLabel })}
      open={open}
      onOpenChange={setOpen}
      submit={
        <Button disabled={isRunning || (nextLabel === null && !label.trim())} onClick={() => run(draft)}>
          {t('auth:documentsStartDraft')}
        </Button>
      }
    >
      {nextLabel === null && (
        <TextField
          id="draft_label"
          label={t('auth:documentsLabelField')}
          hint={t('auth:documentsLabelHint')}
          value={label}
          onValue={setLabel}
        />
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-px"
          checked={reaccept}
          onChange={(event) => setReaccept(event.target.checked)}
        />
        {t('auth:documentsReacceptanceField')}
      </label>
    </Unfold>
  )
}
