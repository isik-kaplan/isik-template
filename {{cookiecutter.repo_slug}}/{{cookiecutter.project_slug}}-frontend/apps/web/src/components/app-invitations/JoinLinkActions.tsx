'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import { anyVersion } from '@isikk/core'
import { useIdempotencyKey } from '@isikk/core/hooks'

/** Revokes a link for good; one nobody has used yet may be deleted instead, leaving for `gone` if given: its own
 *  page, read again, would find nothing. */
export function JoinLinkActions({
  id,
  used,
  revoked,
  gone,
}: {
  id: string
  used: boolean
  revoked: boolean
  gone?: string
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  const revoking = useIdempotencyKey()
  const deleting = useIdempotencyKey()
  const api = () => createApi(apiOrigin())
  const done = (key: ReturnType<typeof useIdempotencyKey>, to?: string) => () => {
    key.used()
    if (to) router.push(to)
    else router.refresh()
  }
  // By the link it was asked for, so whichever row takes it on the way back from proving revokes that one.
  const revoke = useResumableAct('join-links:revoke', (link: string) =>
    submit(() => api().revokeJoinLink(link, { ...anyVersion(), ...revoking.headerFor(link) }), {
      success: t('auth:joinLinkRevoked'),
      failure: t('auth:joinLinkRevokeError'),
      onSuccess: done(revoking),
    })
  )

  return (
    <div className="flex justify-end gap-2">
      {!revoked && (
        <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => revoke(id)}>
          {t('auth:joinLinkRevoke')}
        </Button>
      )}
      {!used && (
        <Button
          variant="destructive"
          size="sm"
          disabled={isSubmitting}
          onClick={() =>
            submit(() => api().deleteJoinLink(id, { ...anyVersion(), ...deleting.headerFor(id) }), {
              success: t('auth:joinLinkDeleted'),
              failure: t('auth:joinLinkDeleteError'),
              onSuccess: done(deleting, gone),
            })
          }
        >
          {t('auth:joinLinkDelete')}
        </Button>
      )}
    </div>
  )
}
