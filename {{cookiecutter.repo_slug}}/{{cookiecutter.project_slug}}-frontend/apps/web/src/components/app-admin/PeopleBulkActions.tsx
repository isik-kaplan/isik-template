'use client'

import { useRouter } from 'next/navigation'

import { type BulkAction, BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useBulkAct } from '@/lib/bulkAct'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Letting the picked people sign in or stopping them, resetting their two-factor authentication, and deleting their
 *  accounts when `deletion` says how; each for every one or, refused for one, none. */
export function PeopleBulkActions({ deletion }: { deletion?: ApiType<'DeletionMode'> }) {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { submit } = useAPISubmit()
  const setting = useIdempotencyKey()

  // Resumes on the way back from proving who's doing it, with the people picked then.
  const set = useResumableAct('people:set-active', (asked: { ids: string[]; isActive: boolean }) =>
    submit(() => createApi(apiOrigin()).setPeopleActive(asked.ids, asked.isActive, setting.keyFor(asked)), {
      success: asked.isActive ? t('auth:peopleActivated') : t('auth:peopleDeactivated'),
      failure: t('auth:peopleBulkError'),
      onSuccess: () => {
        setting.used()
        router.refresh()
      },
    })
  )
  const setActive = (isActive: boolean) => (ids: string[]) => set({ ids, isActive })
  const reset = useBulkAct(
    'people:reset-second-factors-picked',
    (ids, key) => createApi(apiOrigin()).resetSecondFactors(ids, key),
    { success: t('auth:peopleSecondFactorsReset'), failure: t('auth:peopleBulkError') }
  )
  const remove = useBulkAct('people:delete-picked', (ids, key) => createApi(apiOrigin()).deleteAccountsOf(ids, key), {
    success: t('auth:peopleDeleted'),
    failure: t('auth:peopleBulkError'),
  })
  const actions: BulkAction[] = [
    {
      label: t('auth:peopleDeactivate'),
      confirm: { title: t('auth:peopleDeactivateTitle'), description: t('auth:peopleDeactivateHint') },
      destructive: true,
      run: setActive(false),
    },
    {
      label: t('auth:peopleActivate'),
      confirm: { title: t('auth:peopleActivateTitle'), description: t('auth:peopleActivateHint') },
      run: setActive(true),
    },
    {
      label: t('auth:secondFactorReset'),
      confirm: { title: t('auth:peopleSecondFactorsResetTitle'), description: t('auth:peopleSecondFactorsResetHint') },
      destructive: true,
      run: reset,
    },
  ]
  if (deletion) {
    actions.push({
      label: t('auth:peopleDelete'),
      confirm: {
        title: t('auth:peopleDeleteTitle'),
        description: deletion === 'anonymize' ? t('auth:peopleDeleteAnonymizes') : t('auth:peopleDeleteErases'),
      },
      destructive: true,
      run: remove,
    })
  }
  return <BulkActions count={(picked) => t('auth:adminPicked', { count: picked })} actions={actions} />
}
