import { useEffect } from 'react'

{% if cookiecutter.legal_documents != "excluded" -%}
import { AgreementGate } from '@/components'

{% endif -%}
import { registerForPush, showPushesWhileOpen } from '@/lib/push'
import { useAuthenticated } from '@/lib/useAuthenticated'
{%- if cookiecutter.offline != "excluded" %}
import { useKeepCopy } from '@/lib/useKeepCopy'
{%- endif %}

import { useLastNotificationResponse } from 'expo-notifications'
import { Redirect, Slot, router } from 'expo-router'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

export default function AuthenticatedLayout() {
  const authenticated = useAuthenticated()
  const tapped = useLastNotificationResponse()
{%- if cookiecutter.offline != "excluded" %}
  useKeepCopy(authenticated)
{%- endif %}

  useEffect(() => {
    if (!authenticated) return
    showPushesWhileOpen()
    // A simulator has no push token, nor a build without Firebase's file: the app works on without pushes.
    registerForPush().catch(() => undefined)
  }, [authenticated])

  // Also the push that opened the app, from closed.
  useEffect(() => {
    if (authenticated && tapped) router.push('/notifications')
  }, [authenticated, tapped])

  if (authenticated === null) {
    return (
      <View testID="loading-container" style={styles.centered}>
        <ActivityIndicator testID="loading-indicator" />
      </View>
    )
  }

  if (!authenticated) {
    return <Redirect href="/login" />
  }

{% if cookiecutter.legal_documents != "excluded" %}  return (
    <AgreementGate>
      <Slot />
    </AgreementGate>
  )
{% else %}  return <Slot />
{% endif %}}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
