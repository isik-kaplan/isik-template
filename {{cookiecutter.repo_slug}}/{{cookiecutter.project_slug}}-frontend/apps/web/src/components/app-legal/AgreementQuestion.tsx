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

/** Every legal document to agree to, together: what changed in each, its full text and a box to tick, and one button
 *  once all are ticked. */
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
  // By text, so a version that came into force meanwhile starts unticked.
  const [ticked, setTicked] = useState<string[]>([])

  // It takes the place of the page they were on: a screen reader starts here.
  useEffect(() => heading.current?.focus(), [])

  return (
    <AuthCenteredLayout>
      <SessionWatcher />
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <h1 ref={heading} tabIndex={-1} className="text-xl leading-none font-semibold outline-none">
            {t('legal:agreementHeading')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('legal:agreementBody')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="divide-y divide-border border border-border text-sm">
            {owed.map(({ text, title, changes, page }) => (
              <section key={text} aria-label={title} className="flex gap-3 p-4">
                <input
                  id={`agree-${text}`}
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                  checked={ticked.includes(text)}
                  onChange={({ target }) =>
                    setTicked((was) => (target.checked ? [...was, text] : was.filter((each) => each !== text)))
                  }
                />
                <div className="flex min-w-0 flex-col items-start gap-2">
                  <label htmlFor={`agree-${text}`} className="cursor-pointer text-base font-medium">
                    {t('legal:agreementTick', { title })}
                  </label>
                  {changes.length > 0 && (
                    <>
                      <h2 className="font-medium">{t('legal:agreementChanges')}</h2>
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
                  <a href={page} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">
                    {t('legal:agreementRead')}
                    <span className="sr-only">
                      : {title} {t('legal:opensInNewTab')}
                    </span>
                  </a>
                </div>
              </section>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button disabled={sending || !owed.every(({ text }) => ticked.includes(text))} onClick={onAgree}>
            {t('legal:agreementContinue')}
          </Button>
          <div className="flex flex-col items-center gap-2 text-sm">
            <p className="text-muted-foreground">{t('legal:agreementOtherwise')}</p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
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
              <LogoutButton variant="link" className="h-auto p-0 font-normal underline" />
            </div>
          </div>
        </CardContent>
      </Card>
    </AuthCenteredLayout>
  )
}
