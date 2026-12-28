import Link from 'next/link'

import type React from 'react'

import { listPage } from '@/components/app-admin/pages/listPage'
import { Badge } from '@/components/base/badge'

import { emailDomainLists } from './resource'

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="border border-border bg-card p-4 text-sm">
      {children}
    </p>
  )
}

/** The lists temporary email addresses are known by, and whether they are refused at all. */
export default listPage(emailDomainLists, {
  // Whether temporary addresses are refused: undefined while nobody could say.
  load: async ({ api }) => {
    const { data: settings } = await api.siteSettings()
    return settings?.fixed.refuse_temporary_emails ?? settings?.refuse_temporary_emails
  },
  above: ({ t, asked, more: refusing, rows, answered }) => {
    if (refusing === false) {
      return (
        <Notice>
          {t('auth:emailDomainsOff')}{' '}
          <Link href="/settings" className="font-medium underline underline-offset-4">
            {t('auth:adminSettings')}
          </Link>
        </Notice>
      )
    }
    // Only the whole list says there is none: a search or a later page leaves some out.
    const whole = answered && Object.keys(asked).length === 0
    const none = !rows.some((list) => list.effect === 'refuse' && list.domain_count > 0)
    return refusing && whole && none && <Notice>{t('auth:emailDomainsNothing')}</Notice>
  },
  filters: (by) => [by.search()],
  fields: (show, { t, language }) => {
    const readAt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
    return [
      show.own('name', t('auth:adminColumnName')),
      show.text(
        ({ effect }) => (effect === 'allow' ? t('auth:emailDomainsAllow') : t('auth:emailDomainsRefuse')),
        t('auth:emailDomainsEffect')
      ),
      show.text(
        ({ domain_count }) => new Intl.NumberFormat(language).format(domain_count),
        t('auth:emailDomainsCount')
      ),
      {
        label: t('auth:emailDomainsSource'),
        className: 'whitespace-normal',
        cell: ({ url, fetched_at, problem }) =>
          url ? (
            <div className="flex flex-col gap-0.5">
              <span className="break-all">{url}</span>
              <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                {fetched_at
                  ? t('auth:emailDomainsReadAt', { when: readAt.format(new Date(fetched_at)) })
                  : t('auth:emailDomainsNotRead')}
                {problem && <Badge variant="destructive">{problem}</Badge>}
              </span>
            </div>
          ) : (
            t('auth:emailDomainsTyped')
          ),
      },
    ]
  },
})
