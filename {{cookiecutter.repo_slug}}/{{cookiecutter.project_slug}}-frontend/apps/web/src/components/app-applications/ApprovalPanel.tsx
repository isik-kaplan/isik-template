'use client'

import { useRouter } from 'next/navigation'

import { useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { type Scope, ScopeChecklist } from './ScopeChecklist'
import { useIdempotencyKey } from '@isikk/core/hooks'

/** A superuser approving some or all of what an application asks for, or taking it down. One its owner
 *  switched off can only be taken down, and one signing nobody in any more can be deleted. */
export function ApprovalPanel({
  application,
  etag,
  scopes,
}: {
  application: ApiType<'ReviewedApplication'>
  // The read's ETag header, which approving names.
  etag: string | null
  scopes: Scope[]
}) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { isSubmitting, submit } = useAPISubmit()
  // One per act, so a retry after a lost answer is recognised as the same one rather than done twice.
  const approval = useIdempotencyKey()
  const withdrawal = useIdempotencyKey()
  const deletion = useIdempotencyKey()
  // Offered as asked for while waiting, and as last approved once answered.
  const [approved, setApproved] = useState(
    application.approval === 'pending' ? application.requested_scopes : application.approved_scopes
  )
  const requested = scopes.filter((scope) => application.requested_scopes.includes(scope.name))
  const api = () => createApi(apiOrigin())

  // Each resumes on the way back from proving who's acting, with what was asked then, against the version shown.
  const approve = useResumableAct(
    'applications:approve',
    ({ scopes, version }: { scopes: string[]; version: string | null }) =>
      submit((headers) => api().approveOAuthApplication(application.id, scopes, approval.keyFor(scopes), headers), {
        success: t('auth:applicationReviewApproved'),
        failure: t('auth:applicationReviewApproveError'),
        // Against what it asked for when this page loaded, which may have changed since.
        etag: version,
        onStale: () => router.refresh(),
        onSuccess: () => {
          approval.used()
          router.refresh()
        },
      })
  )
  const remove = useResumableAct('applications:delete-reviewed', (version: string | null) =>
    submit(
      (headers) => api().deleteReviewedOAuthApplication(application.id, { ...headers, ...deletion.headerFor(null) }),
      {
        success: t('auth:applicationReviewDeleted'),
        failure: t('auth:applicationReviewDeleteError'),
        etag: version,
        leavesOnSuccess: true,
        onStale: () => router.refresh(),
        onSuccess: () => {
          deletion.used()
          router.push('/app-approvals')
        },
      }
    )
  )

  return (
    <div className="flex flex-col gap-4">
      {application.approval !== 'disabled' && (
        <div className="flex flex-col gap-3">
          <ScopeChecklist
            legend={t('auth:applicationReviewApproveScopes')}
            scopes={requested}
            value={approved}
            onChange={setApproved}
          />
          <Button
            className="self-start"
            disabled={isSubmitting}
            onClick={() => approve({ scopes: approved, version: etag })}
          >
            {t('auth:applicationReviewApprove')}
          </Button>
        </div>
      )}
      {application.approval !== 'withdrawn' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t('auth:applicationReviewWithdrawHint')}</p>
          <Button
            variant="destructive"
            className="self-start"
            disabled={isSubmitting}
            onClick={() =>
              submit(() => api().withdrawOAuthApplication(application.id, withdrawal.keyFor(null)), {
                success: t('auth:applicationReviewWithdrawn'),
                failure: t('auth:applicationReviewWithdrawError'),
                onSuccess: () => {
                  withdrawal.used()
                  router.refresh()
                },
              })
            }
          >
            {t('auth:applicationReviewWithdraw')}
          </Button>
        </div>
      )}
      {(application.approval === 'withdrawn' || application.approval === 'disabled') && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t('auth:applicationReviewDeleteHint')}</p>
          <Button
            variant="destructive"
            className="self-start"
            disabled={isSubmitting}
            // Against the version shown, so a change made since is not deleted unseen.
            onClick={() => remove(etag)}
          >
            {t('auth:applicationReviewDelete')}
          </Button>
        </div>
      )}
    </div>
  )
}
