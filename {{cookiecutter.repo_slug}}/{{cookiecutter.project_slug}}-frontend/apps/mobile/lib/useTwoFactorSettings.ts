import { useEffect } from 'react'

import { webOrigin } from '@/lib/config'
{%- if cookiecutter.offline != "excluded" %}
import { forgetCopy, maySignOut } from '@/lib/offline'
{%- endif %}
import { passkeysSupported } from '@/lib/passkeys'
import { forgetPush } from '@/lib/push'
import { mustEnroll, useSecondFactor, useTotpSupported } from '@/lib/secondFactor'
import { getAuthApi, markSecondFactorSetup } from '@/lib/session'

import { router } from 'expo-router'
import { Linking } from 'react-native'

/** The two-factor screen around its authenticator app: what is asked of the person, what is offered, and the ways out. */
export function useTwoFactorSettings() {
  const secondFactor = useSecondFactor()
  const supported = useTotpSupported()

  useEffect(() => {
    markSecondFactorSetup(true)
    return () => markSecondFactorSetup(false)
  }, [])

  async function logout() {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await maySignOut())) return
{%- endif %}
    await forgetPush().catch(() => undefined)
    await getAuthApi().logout()
{%- if cookiecutter.offline != "excluded" %}
    await forgetCopy().catch(() => undefined)
{%- endif %}
    router.replace('/login')
  }

  return {
    secondFactor,
    offersTotp: supported,
    // allauth offers passkeys with the app whenever it offers either; the device may still lack them.
    offersPasskeys: supported && passkeysSupported(),
    /** Home, where signing out lives, is closed to them until they enroll: this screen must offer it. */
    mustOfferLogout: mustEnroll(secondFactor),
    logout,
    openWebsite: () => void Linking.openURL(`${webOrigin()}/profile/two-factor`),
  }
}
