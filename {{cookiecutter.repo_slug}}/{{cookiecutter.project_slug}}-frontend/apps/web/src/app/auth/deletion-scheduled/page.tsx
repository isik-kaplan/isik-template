import Link from 'next/link'

import { AuthCard } from '@/components/app-auth/AuthCard'

import { sUseTranslation } from '@/i18n'
import { deletionDay } from '@/lib/deletionScheduled'
import { LOGIN_PATH } from '@/lib/sessionChannel'

/** Where asking to delete the account lands: they are signed out, and told how to keep it. */
export default async function DeletionScheduledPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const { t, i18n } = await sUseTranslation(['auth'])
  const date = deletionDay((await searchParams).on, i18n.language)

  return (
    <AuthCard title={t('auth:deletionScheduledTitle')}>
      <p className="text-muted-foreground text-sm">
        {date ? t('auth:deletionScheduledBody', { date }) : t('auth:deletionScheduledBodyUndated')}
      </p>
      <Link href={LOGIN_PATH} className="text-sm underline underline-offset-4">
        {t('auth:deletionScheduledSignIn')}
      </Link>
    </AuthCard>
  )
}
