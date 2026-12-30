'use client'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Switching off and on, and deleting once off; a superuser's decision is not the owner's to undo. */
export function ApplicationLifecycle({
  application,
  etag,
}: {
  application: ApiType<'Application'>
  // The read's ETag header, which deleting it names.
  etag: string | null
}) {
  const { t } = useClientTranslation(['auth'])

  const { id } = application
  const disabling = usePageAct(
    'applications:disable',
    (api, _: void, { key }) => api.disableOAuthApplication(id, key),
    { said: () => ({ done: t('auth:applicationDisabled'), failed: t('auth:applicationDisableError') }) }
  )
  const restoring = usePageAct(
    'applications:restore',
    (api, _: void, { key }) => api.restoreOAuthApplication(id, key),
    { said: () => ({ done: t('auth:applicationRestored'), failed: t('auth:applicationRestoreError') }) }
  )
  const deleting = usePageAct(
    'applications:delete',
    (api, _: string | null, { headers }) => api.deleteOAuthApplication(id, headers),
    {
      version: (version) => version,
      said: () => ({ done: t('auth:applicationDeleted'), failed: t('auth:applicationDeleteError') }),
      leaves: true,
      next: () => '/applications',
    }
  )
  const isRunning = [disabling, restoring, deleting].some((each) => each.isRunning)

  if (application.approval === 'approved') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{t('auth:applicationDisableHint')}</p>
        <Button variant="outline" className="self-start" disabled={isRunning} onClick={() => disabling.run()}>
          {t('auth:applicationDisable')}
        </Button>
      </div>
    )
  }

  if (application.approval === 'disabled') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{t('auth:applicationDisabledHint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={isRunning} onClick={() => restoring.run()}>
            {t('auth:applicationRestore')}
          </Button>
          <ConfirmButton
            label={t('auth:applicationDelete')}
            title={t('auth:applicationDeleteTitle', { name: application.name })}
            hint={t('auth:applicationDeleteHint')}
            confirm={t('auth:applicationReviewDelete')}
            variant="destructive"
            size="default"
            destructive
            disabled={isRunning}
            // Against the version shown, so a change made since is not deleted unseen.
            onConfirm={() => deleting.run(etag)}
          />
        </div>
      </div>
    )
  }

  return (
    <p className="text-sm text-muted-foreground">
      {application.approval === 'pending' ? t('auth:applicationPendingHint') : t('auth:applicationWithdrawnHint')}
    </p>
  )
}
