import { useCallback, useEffect, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { getAuthApi } from '@/lib/session'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import { errorsOf, needsReauthentication } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import { useIsMounted } from '@isikk/core/hooks'
import { router } from 'expo-router'
import { Linking } from 'react-native'

type Setup = { secret: string; url: string }

/** Turning an authenticator app on and off, and the recovery codes that come with it. */
export function useTotpSetup() {
  const { t } = useTranslation()
  // undefined while loading; 'on' once an authenticator app is set up.
  const [setup, setSetup] = useState<Setup | 'on' | undefined>()
  const [loadError, setLoadError] = useState<string | undefined>()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [enrolled, setEnrolled] = useState(false)
  const [codes, setCodes] = useState<string[] | undefined>()
  // How many recovery codes are left of how many, once read; none while there are none.
  const [left, setLeft] = useState<{ unused: number; total: number } | undefined>()
  const [changing, setChanging] = useState(false)
  const [changeError, setChangeError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const { data, error: response } = await getAuthApi().totpStatus()
    if (!isMounted()) return
    if (data) setSetup('on')
    else if (response && 'meta' in response) setSetup({ secret: response.meta.secret, url: response.meta.totp_url })
    else setLoadError(errorsOf(response)?.[0]?.message ?? '')
  }, [isMounted])

  const count = useCallback(async () => {
    const { data } = await getAuthApi().authenticators()
    const recovery = data?.data.find((authenticator) => authenticator.type === 'recovery_codes')
    if (isMounted() && recovery) {
      setLeft({ unused: recovery.unused_code_count as number, total: recovery.total_code_count as number })
    }
  }, [isMounted])

  useEffect(() => {
    void read()
  }, [read])

  useEffect(() => {
    if (setup === 'on') void count()
  }, [setup, count])

  async function showCodes() {
    const { data } = await getAuthApi().recoveryCodes()
    setCodes(data?.data.unused_codes ?? [])
  }

  /** Turns off or remakes what signs them in a second time; a stale sign-in proves it is them first. */
  async function change(act: 'deactivate' | 'regenerate') {
    setChanging(true)
    setChangeError(undefined)
    const api = getAuthApi()
    const { data, error: response } = await (act === 'deactivate'
      ? api.deactivateTotp()
      : api.regenerateRecoveryCodes())
    if (!isMounted()) return
    setChanging(false)
    if (data) {
      if (act === 'regenerate') {
        setCodes((data as { data: { unused_codes: string[] } }).data.unused_codes)
        await count()
        return
      }
      setCodes(undefined)
      setLeft(undefined)
      setSetup(undefined)
      await read()
      return
    }
    // The fetch underneath has already sent them to prove it is them; they press again once back.
    if (needsReauthentication(response)) return
    setChangeError(
      errorsOf(response)?.[0]?.message ??
        t(act === 'deactivate' ? 'profileTwoFactorDeactivateError' : 'profileTwoFactorRegenerateError')
    )
  }

  async function activate() {
    setSubmitting(true)
    setError(undefined)
    try {
      const { data, error: response, response: http } = await getAuthApi().activateTotp(code.trim())
      const throttled = tooManyRequestsMessage(t, http)
      if (throttled) {
        setError(throttled)
        return
      }
      if (data) {
        setSetup('on')
        setEnrolled(true)
        await showCodes()
        return
      }
      // A stale sign-in: the fetch underneath has already sent them to prove it is them.
      if (needsReauthentication(response)) return
      setError(errorsOf(response)?.[0]?.message ?? t('profileTwoFactorCodeError'))
    } finally {
      setSubmitting(false)
    }
  }

  return {
    /** Why the state could not be read, in place of everything else. */
    loadError: loadError === undefined ? undefined : loadError || t('profileTwoFactorLoadError'),
    /** Undefined until it is read, 'on' once an app is set up, else what setting one up needs. */
    setup:
      setup === undefined || setup === 'on'
        ? setup
        : { secret: setup.secret, openApp: () => void Linking.openURL(setup.url) },
    code,
    setCode,
    error,
    submitting,
    activate,
    /** The codes once asked for: empty when they were shown before and may not be again. */
    codes,
    left,
    showCodes: () => void showCodes(),
    changing,
    changeError,
    regenerate: () => void change('regenerate'),
    deactivate: () => void change('deactivate'),
    /** Set up on this very visit, so the way on is offered. */
    justEnrolled: enrolled,
    goHome: () => router.replace('/(authenticated)/home'),
  }
}
