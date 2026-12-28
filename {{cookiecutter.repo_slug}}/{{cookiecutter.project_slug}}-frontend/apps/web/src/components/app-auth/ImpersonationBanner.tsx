'use client'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Impersonation } from '@/lib/impersonation'
import { usePageAct } from '@/lib/usePageAct'

/** On every page while support is signed in as somebody, so nobody forgets whose account they are in. Stop goes
 *  back to the staff member's own account, on the person's page in the admin. */
export function ImpersonationBanner({ impersonation, adminHref }: { impersonation: Impersonation; adminHref: string }) {
  const { t } = useClientTranslation(['auth'])

  const { run, isRunning } = usePageAct('impersonation:stop', (api, _: void, { key }) => api.stopImpersonation(key), {
    said: () => ({ failed: t('auth:impersonationStopError') }),
    leaves: true,
    next: (_, { user }) => new URL(`/people/${user}`, adminHref).href,
  })

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 border-t-2 border-black bg-amber-400 px-4 py-2 text-sm font-medium text-black"
    >
      <span>{t('auth:impersonationBanner', { name: impersonation.name, by: impersonation.by })}</span>
      <Button size="sm" className="bg-black text-white hover:bg-black/80" disabled={isRunning} onClick={() => run()}>
        {t('auth:impersonationStop')}
      </Button>
    </div>
  )
}
