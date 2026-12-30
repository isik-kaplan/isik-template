// First: everything after it may draw an idempotency key or a uuid.
import { ProveGate } from '@/components'

import { useAppearanceChoice } from '@/lib/appearance'
import '@/lib/crypto'
import '@/lib/i18n'
import { useOfferedLanguages } from '@/lib/offeredLanguages'
import '@/lib/sentry'
import { ThemeProvider, useTheme } from '@/theme'

import * as Sentry from '@sentry/react-native'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

function Themed() {
  const { scheme, colors } = useTheme()
  // Never an inline object prop: double braces collide with the template's own syntax.
  const screenOptions = { headerShown: false, contentStyle: { backgroundColor: colors.background } }
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ProveGate>
        <Stack screenOptions={screenOptions} />
      </ProveGate>
    </>
  )
}

function RootLayout() {
  useOfferedLanguages()
  return (
    <ThemeProvider {...useAppearanceChoice()}>
      <Themed />
    </ThemeProvider>
  )
}

// Catches what a render throws, and times the app's start.
export default Sentry.wrap(RootLayout)
