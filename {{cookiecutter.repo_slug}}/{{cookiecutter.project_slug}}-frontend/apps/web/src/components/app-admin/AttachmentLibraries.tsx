'use client'

import { useState } from 'react'

import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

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
  const others = libraries.filter((library) => !holding.includes(library.key))
  const [other, setOther] = useState(others[0]?.key ?? '')
  const labelOf = (key: string) => libraries.find((library) => library.key === key)?.label ?? key
  const said = () => ({ done: t('auth:attachmentLibrariesChanged'), failed: t('auth:attachmentLibrariesError') })
  type Asked = { id: string; library: string }
  const adding = usePageAct(
    'attachments:add-to-library',
    (api, asked: Asked, { key }) => api.addAttachmentToLibrary(asked.id, asked.library, key),
    { said }
  )
  const removing = usePageAct(
    'attachments:remove-from-library',
    (api, asked: Asked, { key }) => api.removeAttachmentFromLibrary(asked.id, asked.library, key),
    { said }
  )
  const isRunning = adding.isRunning || removing.isRunning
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
        disabled={isRunning || other === ''}
        onClick={() => adding.run({ id, library: other })}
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
              <Button variant="ghost" size="sm" disabled={isRunning} onClick={() => removing.run({ id, library: key })}>
                {t('auth:attachmentLibrariesRemove')}
              </Button>
            )}
          </SettingsRow>
        ))}
      </SettingsRows>
    </SettingsPanel>
  )
}
