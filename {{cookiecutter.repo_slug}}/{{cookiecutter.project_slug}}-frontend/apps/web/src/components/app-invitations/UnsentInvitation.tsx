'use client'

import Link from 'next/link'

import { useClientTranslation } from '@/i18n/client'

import { JoinLinkUrl } from './JoinLinkUrl'

/** A new invitation's link, to hand over by other means: no mail was sent, and it is said nowhere else. */
export function UnsentInvitation({ email, link }: { email: string; link: string }) {
  const { t } = useClientTranslation(['auth'])

  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col gap-1">
        <h2 className="font-heading text-sm font-semibold">{t('auth:invitationUnsentTitle', { email })}</h2>
        <p className="text-sm text-muted-foreground">{t('auth:invitationUnsentHint')}</p>
      </div>
      <JoinLinkUrl url={link} label={t('auth:joinLinkUrlLabel', { label: email })} />
      <Link href="/invitations" className="text-sm underline underline-offset-4">
        {t('auth:invitationsBack')}
      </Link>
    </div>
  )
}
