'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Library = ApiType<'AttachmentLibrary'>

/** The libraries holding a file, and - for the attachments' managers - putting it in another or taking it out of one.
 *  isik refuses taking it out of the last library something shows it through, and says so. */
export function AttachmentLibraries({
  id,
  holding,
  libraries,
  mayChange,
}: {
  id: string
  holding: string[]
  libraries: Library[]
  mayChange: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const adding = useIdempotencyKey()
  const removing = useIdempotencyKey()
  const others = libraries.filter((library) => !holding.includes(library.key))
  const [other, setOther] = useState(others[0]?.key ?? '')
  const labelOf = (key: string) => libraries.find((library) => library.key === key)?.label ?? key
  const api = () => createApi(apiOrigin())
  const done = (key: { used: () => void }) => ({
    success: t('auth:attachmentLibrariesChanged'),
    failure: t('auth:attachmentLibrariesError'),
    onSuccess: () => {
      key.used()
      router.refresh()
    },
  })
  const actions = mayChange && others.length > 0 && (
    <div className="flex items-center gap-2">
      <select
        aria-label={t('auth:attachmentLibrariesAddLabel')}
        value={other}
        onChange={(event) => setOther(event.target.value)}
        className="h-8 border border-input bg-transparent px-2 text-sm"
      >
        {others.map((library) => (
          <option key={library.key} value={library.key}>
            {library.label}
          </option>
        ))}
      </select>
      <Button
        variant="outline"
        size="sm"
        disabled={isSubmitting || other === ''}
        onClick={() => submit(() => api().addAttachmentToLibrary(id, other, adding.keyFor(other)), done(adding))}
      >
        {t('auth:attachmentLibrariesAdd')}
      </Button>
    </div>
  )

  return (
    <SettingsPanel title={t('auth:attachmentLibrariesTitle')} actions={actions}>
      <SettingsRows>
        {holding.map((key) => (
          <SettingsRow key={key} label={labelOf(key)}>
            {mayChange && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isSubmitting}
                onClick={() =>
                  submit(() => api().removeAttachmentFromLibrary(id, key, removing.keyFor(key)), done(removing))
                }
              >
                {t('auth:attachmentLibrariesRemove')}
              </Button>
            )}
          </SettingsRow>
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
