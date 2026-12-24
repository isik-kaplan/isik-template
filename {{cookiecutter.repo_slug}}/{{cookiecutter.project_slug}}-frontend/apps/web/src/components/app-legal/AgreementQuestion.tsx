'use client'

import Link from 'next/link'

import { useEffect, useRef, useState } from 'react'

import { AuthCenteredLayout } from '@/components/app-auth/AuthCard'
import { LogoutButton } from '@/components/app-auth/LogoutButton'
import { SessionWatcher } from '@/components/app/SessionWatcher'
import { Button } from '@/components/base/button'
import { Card, CardContent, CardHeader } from '@/components/base/card'

import { useClientTranslation } from '@/i18n/client'
import { type DocumentToAgree, leavingHref } from '@/lib/agreements'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

/** What else somebody who won't agree may do, of what there is here; nothing until the server says. */
function useWaysToLeave() {
{%- if cookiecutter.data_export != "excluded" %}
  const [mayExport, setMayExport] = useState(false)
{%- endif %}
  const [mayDelete, setMayDelete] = useState(false)

  useEffect(() => {
    const api = createApi(apiOrigin())
{%- if cookiecutter.data_export != "excluded" %}
    api
      .dataExports()
      .then(({ data }) => setMayExport(data !== undefined && (data.enabled || data.exports.length > 0)))
      .catch(() => undefined)
{%- endif %}
    api
      .me()
      .then(({ data }) => setMayDelete(data?.self_deletion === true))
      .catch(() => undefined)
  }, [])

  return { {% if cookiecutter.data_export != "excluded" %}mayExport, {% endif %}mayDelete }
}

/** Every legal document to agree to, together: what changed in each, its full text, and one button for them all. */
export function AgreementQuestion({
  owed,
  error,
  sending,
  onAgree,
}: {
  owed: DocumentToAgree[]
  error?: string
  sending: boolean
  onAgree: () => void
}) {
  const { t } = useClientTranslation(['legal'])
  const { {% if cookiecutter.data_export != "excluded" %}mayExport, {% endif %}mayDelete } = useWaysToLeave()
  const heading = useRef<HTMLHeadingElement>(null)

  // It takes the place of the page they were on: a screen reader starts here.
  useEffect(() => heading.current?.focus(), [])

  return (
    <AuthCenteredLayout>
      <SessionWatcher />
      <Card className="w-full max-w-lg">
        <CardHeader>
          <h1 ref={heading} tabIndex={-1} className="text-xl leading-none font-semibold outline-none">
            {t('legal:agreementHeading')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('legal:agreementBody')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {owed.map(({ text, title, changes, page }) => (
            <section key={text} aria-labelledby={`agree-${text}`} className="flex flex-col gap-2 text-sm">
              <h2 id={`agree-${text}`} className="text-base font-semibold">
                {title}
              </h2>
              {changes.length > 0 && (
                <>
                  <h3 className="font-medium">{t('legal:agreementChanges')}</h3>
                  <dl className="flex flex-col gap-2">
                    {changes.map(({ label, note }) => (
                      <div key={label}>
                        <dt className="text-muted-foreground">{t('legal:agreementVersion', { label })}</dt>
                        <dd className="break-words whitespace-pre-line">{note}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              {/* A new tab, so the question is still here once it is read. */}
              <a
                href={page}
                target="_blank"
                rel="noreferrer"
                className="self-start text-primary underline underline-offset-4"
              >
                {t('legal:agreementRead', { title })}
                <span className="sr-only"> {t('legal:opensInNewTab')}</span>
              </a>
            </section>
          ))}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button disabled={sending} onClick={onAgree}>
            {t('legal:agreementAgree')}
          </Button>
          <div className="flex flex-col items-center gap-2 text-sm">
            <p className="text-muted-foreground">{t('legal:agreementOtherwise')}</p>
{%- if cookiecutter.data_export != "excluded" %}
            {mayExport && (
              <Link href={leavingHref('data-export')} className="text-primary underline underline-offset-4">
                {t('legal:agreementExport')}
              </Link>
            )}
{%- endif %}
            {mayDelete && (
              <Link href={leavingHref('delete-account')} className="text-primary underline underline-offset-4">
                {t('legal:agreementDelete')}
              </Link>
            )}
            <LogoutButton variant="ghost" />
          </div>
        </CardContent>
      </Card>
    </AuthCenteredLayout>
  )
}
