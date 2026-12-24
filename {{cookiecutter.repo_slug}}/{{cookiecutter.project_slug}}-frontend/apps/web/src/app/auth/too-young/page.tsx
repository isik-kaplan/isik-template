import { AuthCard } from '@/components/app-auth/AuthCard'

import { sUseTranslation } from '@/i18n'

/** Where somebody too young for an account ends, whichever way they came in. No link on: there is no way on. */
export default async function TooYoungPage() {
  const { t } = await sUseTranslation(['auth'])

  return (
    <AuthCard title={t('auth:tooYoungTitle')}>
      <p className="text-sm">{t('auth:tooYoungBody')}</p>
      <p className="text-muted-foreground text-sm">{t('auth:tooYoungDeleted')}</p>
    </AuthCard>
  )
}
