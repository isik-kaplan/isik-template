'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useState } from 'react'

import { FIELD_CLASS } from '@/components/app-applications/fieldClass'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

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
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const [name, setName] = useState(list?.name ?? '')
  const [effect, setEffect] = useState<'refuse' | 'allow'>(list?.effect ?? 'refuse')
  const [linked, setLinked] = useState(Boolean(list?.url))
  const [url, setUrl] = useState(list?.url ?? '')
  const [text, setText] = useState(list?.text ?? '')
  const api = () => createApi(apiOrigin())

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const changes = { name, effect, url: linked ? url : '', text: linked ? '' : text }
    const settled = {
      success: t('auth:emailDomainsSaved'),
      failure: t('auth:emailDomainsSaveError'),
      leavesOnSuccess: !list,
      onStale: () => router.refresh(),
    }
    if (list) {
      await submit(
        (headers) => api().updateEmailDomainList(list.id, changes, { ...headers, ...saving.headerFor(changes) }),
        {
          ...settled,
          etag,
          onSuccess: () => {
            saving.used()
            router.refresh()
          },
        }
      )
    } else {
      await submit(() => api().createEmailDomainList(changes, saving.keyFor(changes)), {
        ...settled,
        onSuccess: () => {
          saving.used()
          router.push('/email-domains')
        },
      })
    }
  }

  const remove = (id: string) =>
    submit((headers) => api().deleteEmailDomainList(id, { ...headers, ...deleting.headerFor(null) }), {
      success: t('auth:emailDomainsDeleted'),
      failure: t('auth:emailDomainsDeleteError'),
      etag,
      leavesOnSuccess: true,
      onStale: () => router.refresh(),
      onSuccess: () => {
        deleting.used()
        router.push('/email-domains')
      },
    })

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="domains_name">{t('auth:adminColumnName')}</Label>
        <Input
          id="domains_name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="domains_effect">{t('auth:emailDomainsEffect')}</Label>
        <select
          id="domains_effect"
          value={effect}
          aria-describedby="domains_effect_hint"
          onChange={(event) => setEffect(event.target.value as typeof effect)}
          className="h-9 border border-input bg-transparent px-2 text-sm"
        >
          <option value="refuse">{t('auth:emailDomainsRefuse')}</option>
          <option value="allow">{t('auth:emailDomainsAllow')}</option>
        </select>
        <p id="domains_effect_hint" className="text-sm text-muted-foreground">
          {t('auth:emailDomainsEffectHint')}
        </p>
      </div>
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="domains_url">{t('auth:emailDomainsUrl')}</Label>
          <Input
            id="domains_url"
            type="url"
            required
            maxLength={500}
            placeholder="https://"
            aria-describedby="domains_url_hint"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          <p id="domains_url_hint" className="text-sm text-muted-foreground">
            {t('auth:emailDomainsUrlHint')}
          </p>
        </div>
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
          <div className="flex flex-col gap-2">
            <Label htmlFor="domains_text">{t('auth:emailDomainsText')}</Label>
            <textarea
              id="domains_text"
              required
              rows={12}
              className={FIELD_CLASS}
              aria-describedby="domains_text_hint"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <p id="domains_text_hint" className="text-sm text-muted-foreground">
              {t('auth:emailDomainsTextHint')}
            </p>
          </div>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {list ? t('auth:emailDomainsSave') : t('auth:emailDomainsCreate')}
        </Button>
        {list && (
          <Button type="button" variant="destructive" disabled={isSubmitting} onClick={() => remove(list.id)}>
            {t('auth:emailDomainsDelete')}
          </Button>
        )}
      </div>
    </form>
  )
}
