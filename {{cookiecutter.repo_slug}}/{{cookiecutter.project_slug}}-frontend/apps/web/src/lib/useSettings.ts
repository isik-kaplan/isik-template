'use client'

import { useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'

import { type ApiType, detailOf, etagOf, messagesOf, toFormErrors } from '@{{ cookiecutter.repo_slug }}/api'

import { ifMatch } from '@isikk/core'
import { toast } from 'sonner'

type Setting = ApiType<'Setting'>

/** Somebody's settings as they stand, what is typed but not saved, and changing one against the version read. */
export function useSettings({
  initialSettings,
  initialEtag,
}: {
  initialSettings: Setting[]
  initialEtag: string | null
}) {
  const { t } = useClientTranslation(['auth'])
  const [settings, setSettings] = useState(initialSettings)
  const [etag, setEtag] = useState(initialEtag)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<string | null>(null)

  async function reread() {
    const response = await createApi(apiOrigin()).settings()
    if (response.data) {
      setSettings(response.data)
      setEtag(etagOf(response.response))
    }
  }

  async function change(setting: Setting, value: unknown) {
    if (etag === null) return
    setPending(setting.name)
    const body = { type: setting.type, value } as ApiType<'PatchedSettingValueRequest'>
    const { data, error, response } = await createApi(apiOrigin()).changeSetting(setting.name, body, ifMatch(etag))
    setPending(null)
    if (data) {
      setSettings((current) => current.map((each) => (each.name === data.name ? data : each)))
      setEtag(etagOf(response))
      setDrafts(({ [setting.name]: _saved, ...rest }) => rest)
      toast.success(t('auth:profileSettingsSaved'))
      return
    }
    if (response.status === 412) {
      toast.error(t('common:staleChanged'))
      await reread()
      return
    }
    // A refused value names it on `value`; any other refusal says why in `detail`.
    toast.error(messagesOf(toFormErrors(error)) ?? detailOf(error) ?? t('auth:profileSettingsSaveError'))
  }

  return {
    settings,
    drafts,
    setDrafts,
    /** The name of the one being changed. */
    pending,
    change,
  }
}
