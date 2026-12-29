import Link from 'next/link'

import { AuthCard } from '@/components/app-auth/AuthCard'
import { When } from '@/components/app/When'

import { sUseTranslation } from '@/i18n'
import { deletionMoment } from '@/lib/deletionScheduled'
import { LOGIN_PATH } from '@/lib/sessionChannel'
import { HERE } from '@/lib/when'

/** Where asking to delete the account lands: they are signed out, and told how to keep it. */
export default async function DeletionScheduledPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const { t } = await sUseTranslation(['auth'])
  const at = deletionMoment((await searchParams).on)

  return (
    <AuthCard title={t('auth:deletionScheduledTitle')}>
      <p className="text-muted-foreground text-sm">
        {at ? (
          <When at={at} as="day" said={t('auth:deletionScheduledBody', { date: HERE })} />
        ) : (
          t('auth:deletionScheduledBodyUndated')
        )}
      </p>
      <Link href={LOGIN_PATH} className="text-sm underline underline-offset-4">
        {t('auth:deletionScheduledSignIn')}
      </Link>
    </AuthCard>
  )
}
