import { type ReactNode, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { look, useTheme } from '@/theme'

import { hiddenSecret } from '@{{ cookiecutter.repo_slug }}/api'

import { Text } from './Text'
import { TextButton } from './TextButton'
import { setStringAsync } from 'expo-clipboard'
import { StyleSheet, View } from 'react-native'

/**
 * Something shown this once, framed to stand out and hidden until asked for. `children` stand beside the button that
 * copies it.
 */
export function OneTimeSecret({ testID, value, children }: { testID: string; value: string; children?: ReactNode }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  const copy = async () => setCopied(await setStringAsync(value))
  return (
    <>
      <View style={look.framed(useTheme())}>
        <Text testID={testID} selectable={shown}>
          {shown ? value : hiddenSecret(value)}
        </Text>
      </View>
      <View testID={`${testID}-actions`} style={styles.actions}>
        <TextButton
          testID={`${testID}-copy`}
          label={copied ? t('oneTimeSecretCopied') : t('oneTimeSecretCopy')}
          onPress={() => void copy()}
        />
        <TextButton
          testID={`${testID}-show`}
          label={shown ? t('oneTimeSecretHide') : t('oneTimeSecretShow')}
          onPress={() => setShown(!shown)}
        />
        {children}
      </View>
    </>
  )
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 } })
