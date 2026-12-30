'use client'

import { useState } from 'react'

import { ChoiceField, LinesField, RecordForm, TextField } from '@/components/app/fields'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useRecord } from '@/lib/useRecord'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

type Changes = { name: string; effect: 'refuse' | 'allow'; url: string; text: string }

/** A list of email domains to refuse or always allow: typed in, filled from a file, or read from a link every day.
 *  With `list`, changes and deletes that one, against `etag`. */
export function EmailDomainListForm({
  list,
  etag = null,
}: {
  list?: ApiType<'EmailDomainList'>
  etag?: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const [name, setName] = useState(list?.name ?? '')
  const [effect, setEffect] = useState<'refuse' | 'allow'>(list?.effect ?? 'refuse')
  const [linked, setLinked] = useState(Boolean(list?.url))
  const [url, setUrl] = useState(list?.url ?? '')
  const [text, setText] = useState(list?.text ?? '')
  const changes: Changes = { name, effect, url: linked ? url : '', text: linked ? '' : text }
  const record = useRecord(list, etag, {
    name: 'email-domains',
    path: '/email-domains',
    create: (api, asked: Changes, { key }) => api.createEmailDomainList(asked, key),
    update: (api, id, asked, { headers }) => api.updateEmailDomainList(id, asked, headers),
    remove: (api, id, { headers }) => api.deleteEmailDomainList(id, headers),
    said: {
      saved: t('auth:emailDomainsSaved'),
      saveError: t('auth:emailDomainsSaveError'),
      deleted: t('auth:emailDomainsDeleted'),
      deleteError: t('auth:emailDomainsDeleteError'),
    },
  })

  return (
    <RecordForm
      record={record}
      changes={changes}
      saveLabel={list ? t('auth:emailDomainsSave') : t('auth:emailDomainsCreate')}
      deleteLabel={t('auth:emailDomainsDelete')}
      deleteTitle={t('auth:recordDeleteTitle', { name: list?.name })}
      deleteHint={t('auth:emailDomainsDeleteHint')}
    >
      <TextField
        id="domains_name"
        label={t('auth:adminColumnName')}
        required
        maxLength={100}
        value={name}
        onValue={setName}
      />
      <ChoiceField
        id="domains_effect"
        label={t('auth:emailDomainsEffect')}
        hint={t('auth:emailDomainsEffectHint')}
        value={effect}
        options={[
          { value: 'refuse', label: t('auth:emailDomainsRefuse') },
          { value: 'allow', label: t('auth:emailDomainsAllow') },
        ]}
        onValue={setEffect}
      />
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 font-medium">{t('auth:emailDomainsSource')}</legend>
        {[false, true].map((link) => (
          <label key={String(link)} className="flex items-center gap-2">
            <input type="radio" name="source" checked={linked === link} onChange={() => setLinked(link)} />
            {link ? t('auth:emailDomainsFromLink') : t('auth:emailDomainsTyped')}
          </label>
        ))}
      </fieldset>
      {linked ? (
        <TextField
          id="domains_url"
          type="url"
          label={t('auth:emailDomainsUrl')}
          hint={t('auth:emailDomainsUrlHint')}
          required
          maxLength={500}
          placeholder="https://"
          value={url}
          onValue={setUrl}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="domains_file">{t('auth:emailDomainsFile')}</Label>
            <Input
              id="domains_file"
              type="file"
              accept=".txt,.csv,text/plain"
              onChange={async (event) => {
                // None when they close the picker again.
                for (const file of event.target.files!) setText(await file.text())
              }}
            />
          </div>
          <LinesField
            id="domains_text"
            label={t('auth:emailDomainsText')}
            hint={t('auth:emailDomainsTextHint')}
            required
            rows={12}
            value={text}
            onValue={setText}
          />
        </>
      )}
    </RecordForm>
  )
}
