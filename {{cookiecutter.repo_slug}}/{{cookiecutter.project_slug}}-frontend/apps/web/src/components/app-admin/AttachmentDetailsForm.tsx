'use client'

import { useState } from 'react'

import { SettingsPanel, SettingsPanelBody } from '@/components/app/SettingsPanel'
import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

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
  const [name, setName] = useState(savedName)
  const [alt, setAlt] = useState(savedAlt)
  const change = { name: name.trim(), alt }
  const unchanged = change.name === savedName && change.alt === savedAlt
  const { run, isRunning } = usePageAct(
    'attachments:change',
    (api, asked: { id: string; change: typeof change; version: string | null }, { headers }) =>
      api.changeAttachment(asked.id, asked.change, headers),
    {
      version: ({ version }) => version,
      said: () => ({ done: t('auth:attachmentSaved'), failed: t('auth:attachmentSaveError') }),
    }
  )
  const footer = mayChange && (
    <Button
      size="sm"
      disabled={isRunning || unchanged || change.name === ''}
      onClick={() => run({ id, change, version: etag })}
    >
      {t('auth:attachmentSave')}
    </Button>
  )

  return (
    <SettingsPanel title={t('auth:attachmentDetailsTitle')} footer={footer}>
      <SettingsPanelBody>
        <div className="flex flex-col gap-4">
          <TextField
            id="attachment_name"
            label={t('auth:attachmentNameLabel')}
            value={name}
            disabled={!mayChange}
            onValue={setName}
          />
          <TextField
            id="attachment_alt"
            label={t('auth:attachmentAltLabel')}
            value={alt}
            disabled={!mayChange}
            onValue={setAlt}
          />
        </div>
      </SettingsPanelBody>
    </SettingsPanel>
  )
}
