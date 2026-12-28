import { useCallback, useEffect, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import { type ApiType, detailOf, messagesOf, toFormErrors } from '@{{ cookiecutter.repo_slug }}/api'

import { etagOf, ifMatch } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'

export type Setting = ApiType<'Setting'>
type Feature = ApiType<'Feature'>

/** Somebody's settings as they stand, what is typed but not saved, and changing one. */
export function useSettings() {
  const { t, i18n } = useTranslation()
  const [settings, setSettings] = useState<Setting[]>([])
  const [features, setFeatures] = useState<Feature[]>([])
  // The read's version, null when it carried none: a save is then refused rather than sent unversioned.
  const [etag, setEtag] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const [{ data, response }, held] = await Promise.all([getApi().settings(), getApi().features()])
    if (!isMounted()) return
    setSettings(data ?? [])
    setEtag(data ? etagOf(response) : null)
    setFeatures((held.data ?? []).filter((feature) => feature.held))
  }, [isMounted])

  useEffect(() => {
    void read()
  }, [read])

  function forget(name: string) {
    setDrafts(({ [name]: _dropped, ...rest }) => rest)
  }

  async function change(setting: Setting, value: unknown) {
    if (etag === null) return
    setError(undefined)
    setPending(setting.name)
    const body = { type: setting.type, value } as ApiType<'PatchedSettingValueRequest'>
    const { data, error: refusal, response } = await getApi().changeSetting(setting.name, body, ifMatch(etag))
    if (!isMounted()) return
    setPending(null)
    if (data) {
      setSettings((current) => current.map((each) => (each.name === data.name ? data : each)))
      setEtag(etagOf(response))
      forget(setting.name)
      return
    }
    if (response.status === 412) {
      setError(t('settingsChangedElsewhere'))
      await read()
      return
    }
    // A refused value names it on `value`; any other refusal says why in `detail`.
    setError(messagesOf(toFormErrors(refusal)) ?? detailOf(refusal) ?? t('settingsSaveError'))
  }

  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

  return { day, forget, change, settings, features, drafts, setDrafts, pending, error }
}
