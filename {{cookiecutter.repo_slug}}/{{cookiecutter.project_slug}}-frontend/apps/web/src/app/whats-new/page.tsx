import type { Metadata } from 'next'
import Link from 'next/link'

import { sUseTranslation } from '@/i18n'
import { getLanguage } from '@/lib/getSession'
import { serverApi } from '@/lib/serverApi'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await sUseTranslation(['legal'])
  return { title: t('legal:whatsNewHeading') }
}

/** Every release and what it brings, newest first, from the release notes in the visitor's language. */
export default async function WhatsNewPage() {
  const [{ t }, api, language] = await Promise.all([sUseTranslation(['legal']), serverApi(), getLanguage()])
  const { data: releases = [] } = await api.releaseNotes(language)
  // A release's date is a day, not a moment: read in UTC it stays the day it was written.
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' })

  return (
    <main className="flex w-full max-w-2xl flex-1 flex-col gap-8 self-center p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t('legal:whatsNewHeading')}</h1>
        <p className="text-muted-foreground">{t('legal:whatsNewLead')}</p>
      </header>
      {releases.length === 0 && <p className="text-muted-foreground">{t('legal:whatsNewEmpty')}</p>}
      {releases.map((release) => (
        <section
          key={release.version}
          aria-labelledby={`release-${release.version}`}
          className="flex flex-col gap-4 border-t border-border pt-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={`release-${release.version}`} className="text-xl font-semibold">
              {t('legal:whatsNewVersion', { version: release.version })}
            </h2>
            <time dateTime={release.date} className="text-muted-foreground text-sm">
              {day.format(new Date(release.date))}
            </time>
          </div>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {release.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ))}
      <Link href="/" className="text-primary self-center text-sm underline underline-offset-4">
        {t('legal:backHome')}
      </Link>
    </main>
  )
}
