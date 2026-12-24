'use client'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { chooseAnalytics, useAnalyticsChoice } from '@/lib/analyticsChoice'

/** Where the banner's answer is read and changed, as easily as it was given. */
export function AnalyticsChoice() {
  const { t } = useClientTranslation(['legal'])
  const choice = useAnalyticsChoice()
  if (choice === 'unknown') return null
  const said = {
    accepted: t('legal:analyticsAccepted'),
    rejected: t('legal:analyticsRejected'),
    refused: t('legal:analyticsRefused'),
    unasked: t('legal:analyticsUnasked'),
  }[choice]

  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status">{said}</p>
      {choice !== 'refused' && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={choice === 'rejected'}
            onClick={() => chooseAnalytics('rejected')}
          >
            {t('legal:analyticsReject')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={choice === 'accepted'}
            onClick={() => chooseAnalytics('accepted')}
          >
            {t('legal:analyticsAccept')}
          </Button>
        </div>
      )}
    </div>
  )
}
