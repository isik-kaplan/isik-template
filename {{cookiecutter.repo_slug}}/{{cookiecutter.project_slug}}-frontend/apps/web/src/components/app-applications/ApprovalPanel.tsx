'use client'

import { useState } from 'react'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { type Scope, ScopeChecklist } from './ScopeChecklist'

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
  // Offered as asked for while waiting, and as last approved once answered.
  const [approved, setApproved] = useState(
    application.approval === 'pending' ? application.requested_scopes : application.approved_scopes
  )
  const requested = scopes.filter((scope) => application.requested_scopes.includes(scope.name))

  const { id } = application
  const approving = usePageAct(
    'applications:approve',
    (api, { scopes }: { scopes: string[]; version: string | null }, { key, headers }) =>
      api.approveOAuthApplication(id, scopes, key, headers),
    {
      // Against what it asked for when this page loaded, which may have changed since.
      version: ({ version }) => version,
      said: () => ({ done: t('auth:applicationReviewApproved'), failed: t('auth:applicationReviewApproveError') }),
    }
  )
  const withdrawing = usePageAct(
    'applications:withdraw',
    (api, _: void, { key }) => api.withdrawOAuthApplication(id, key),
    { said: () => ({ done: t('auth:applicationReviewWithdrawn'), failed: t('auth:applicationReviewWithdrawError') }) }
  )
  const deleting = usePageAct(
    'applications:delete-reviewed',
    (api, _: string | null, { headers }) => api.deleteReviewedOAuthApplication(id, headers),
    {
      version: (version) => version,
      said: () => ({ done: t('auth:applicationReviewDeleted'), failed: t('auth:applicationReviewDeleteError') }),
      leaves: true,
      next: () => '/app-approvals',
    }
  )
  const isRunning = [approving, withdrawing, deleting].some((each) => each.isRunning)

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
            disabled={isRunning}
            onClick={() => approving.run({ scopes: approved, version: etag })}
          >
            {t('auth:applicationReviewApprove')}
          </Button>
        </div>
      )}
      {application.approval !== 'withdrawn' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t('auth:applicationReviewWithdrawHint')}</p>
          <ConfirmButton
            label={t('auth:applicationReviewWithdraw')}
            title={t('auth:applicationReviewWithdrawTitle', { name: application.name })}
            hint={t('auth:applicationReviewWithdrawAsk')}
            variant="destructive"
            size="default"
            className="self-start"
            destructive
            disabled={isRunning}
            onConfirm={() => withdrawing.run()}
          />
        </div>
      )}
      {(application.approval === 'withdrawn' || application.approval === 'disabled') && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t('auth:applicationReviewDeleteHint')}</p>
          <ConfirmButton
            label={t('auth:applicationReviewDelete')}
            title={t('auth:applicationDeleteTitle', { name: application.name })}
            hint={t('auth:applicationDeleteHint')}
            variant="destructive"
            size="default"
            className="self-start"
            destructive
            disabled={isRunning}
            // Against the version shown, so a change made since is not deleted unseen.
            onConfirm={() => deleting.run(etag)}
          />
        </div>
      )}
    </div>
  )
}
