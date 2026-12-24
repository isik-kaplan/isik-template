import { redirect } from 'next/navigation'

import { AgeQuestion } from '@/components/app-auth/AgeQuestion'
import { AuthCard } from '@/components/app-auth/AuthCard'
import { LogoutButton } from '@/components/app-auth/LogoutButton'

import { sUseTranslation } from '@/i18n'
import { requireSession } from '@/lib/getSession'

/** The one page an account opens while it waits for a birth date. */
export default async function AgePage() {
  const { user } = await requireSession()
  if (!user.age_due) redirect('/')
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:ageTitle')} footer={<LogoutButton variant="ghost" />}>
      <p className="text-sm">{t('auth:ageBody')}</p>
      <AgeQuestion />
    </AuthCard>
  )
}
