import type { Metadata } from 'next'
import Link from 'next/link'

import { EmptyState } from '@/components/app/EmptyState'

import { sUseTranslation } from '@/i18n'
import { getLanguage } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'
import { cn } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:whatsNewHeading') }
}

/** Every release and what it brings, newest first, from the release notes in the visitor's language. */
export default async function WhatsNewPage() {
  const [{ t }, api, language] = await Promise.all([sUseTranslation(['legal']), serverApi(), getLanguage()])
  const { data: releases = [] } = await api.releaseNotes(language)
  // A release's date is a day, not a moment: read in UTC it stays the day it was written.
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })

  return (
    <main className="flex w-full max-w-2xl flex-1 flex-col gap-8 self-center p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t('legal:whatsNewHeading')}</h1>
        <p className="text-muted-foreground">{t('legal:whatsNewLead')}</p>
      </header>
      {releases.length === 0 && <EmptyState>{t('legal:whatsNewEmpty')}</EmptyState>}
      <div className="flex flex-col">
        {releases.map((release, index) => (
          <section key={release.version} aria-labelledby={`release-${release.version}`} className="flex gap-4">
            {/* The line through the releases, from the newest, whose square is filled. */}
            <div aria-hidden className="flex flex-col items-center gap-1.5 pt-2">
              <span
                className={cn(
                  'size-3 shrink-0 border-2',
                  index === 0 ? 'border-foreground bg-foreground' : 'border-muted-foreground'
                )}
              />
              <span className="bg-border w-px flex-1" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2 pb-8">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 id={`release-${release.version}`} className="text-xl font-semibold">
                  {release.version}
                </h2>
                <time dateTime={release.date} className="text-muted-foreground text-sm">
                  {day.format(new Date(release.date))}
                </time>
              </div>
              <ul className="marker:text-muted-foreground flex list-[square] flex-col gap-1.5 pl-5">
                {release.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </div>
      <Link href="/" className="text-primary self-center text-sm underline underline-offset-4">
        {t('legal:backHome')}
      </Link>
    </main>
  )
}
