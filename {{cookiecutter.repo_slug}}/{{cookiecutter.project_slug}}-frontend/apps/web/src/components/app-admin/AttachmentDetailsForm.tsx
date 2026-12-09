'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** A file's name and alt text, changed against the version read; a name another file in its library holds is
 *  refused, as isik says why. */
export function AttachmentDetailsForm({
  id,
  etag,
  name: savedName,
  alt: savedAlt,
  mayChange,
}: {
  id: string
  etag: string | null
  name: string
  alt: string
  mayChange: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const [name, setName] = useState(savedName)
  const [alt, setAlt] = useState(savedAlt)
  const change = { name: name.trim(), alt }
  const unchanged = change.name === savedName && change.alt === savedAlt
  const footer = mayChange && (
    <Button
      size="sm"
      disabled={isSubmitting || unchanged || change.name === ''}
      onClick={() =>
        submit(
          (headers) => createApi(apiOrigin()).changeAttachment(id, change, { ...headers, ...saving.headerFor(change) }),
          {
            success: t('auth:attachmentSaved'),
            failure: t('auth:attachmentSaveError'),
            etag,
            onStale: () => router.refresh(),
            onSuccess: () => {
              saving.used()
              router.refresh()
            },
          }
        )
      }
    >
      {t('auth:attachmentSave')}
    </Button>
  )

  return (
    <SettingsPanel title={t('auth:attachmentDetailsTitle')} footer={footer}>
      <SettingsPanelBody>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="attachment_name">{t('auth:attachmentNameLabel')}</Label>
            <Input
              id="attachment_name"
              value={name}
              disabled={!mayChange}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="attachment_alt">{t('auth:attachmentAltLabel')}</Label>
            <Input
              id="attachment_alt"
              value={alt}
              disabled={!mayChange}
              onChange={(event) => setAlt(event.target.value)}
            />
          </div>
        </div>
      </SettingsPanelBody>
    </SettingsPanel>
  )
}
