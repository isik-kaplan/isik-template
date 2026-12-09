'use client'

import { useRouter } from 'next/navigation'

import { type BulkAction, BulkActions } from '@/components/app/BulkSelection'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useAPISubmit } from '@/lib/submit'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Letting the picked people sign in, or stopping them; every one or, refused for one, none. */
export function PeopleBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const router = useRouter()
  const { submit } = useAPISubmit()
  const setting = useIdempotencyKey()

  const setActive = (isActive: boolean) => (ids: string[]) => {
    const asked = { ids, isActive }
    return submit(() => createApi(apiOrigin()).setPeopleActive(ids, isActive, setting.keyFor(asked)), {
      success: isActive ? t('auth:peopleActivated') : t('auth:peopleDeactivated'),
      failure: t('auth:peopleBulkError'),
      onSuccess: () => {
        setting.used()
        router.refresh()
      },
    })
  }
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
  ]
  return <BulkActions count={(picked) => t('auth:adminPicked', { count: picked })} actions={actions} />
}
