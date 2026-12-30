import type { ReactNode } from 'react'

import { useTranslation } from '@/lib/i18n'
import { look } from '@/theme'

import { TextButton } from './TextButton'
import { router } from 'expo-router'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

type ScreenProps = {
  testID: string
  // A way back for a screen pushed on top of another; the stack draws no header.
  back?: boolean
  // For a list, which starts at the top however short it is.
  top?: boolean
  children: ReactNode
}

export function Screen({ testID, back, top, children }: ScreenProps) {
  const { t } = useTranslation()
  // A long screen starts at the very top, where the clock and the camera are: it scrolls below them instead.
  const below = { marginTop: useSafeAreaInsets().top }
  return (
    <ScrollView
      testID={testID}
      style={below}
      contentContainerStyle={look.screen(top)}
      keyboardShouldPersistTaps="handled"
    >
      {back && (
        <View style={look.backBar()}>
          <TextButton testID="back-button" label={t('back')} onPress={() => router.back()} />
        </View>
      )}
      {children}
    </ScrollView>
  )
}
