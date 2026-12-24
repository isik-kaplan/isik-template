import { type ComponentRef, useEffect, useRef } from 'react'

import { leaveThisPhone } from '@/lib/ageGate'
import { useTranslation } from '@/lib/i18n'
import { useServerSwitches } from '@/lib/serverSwitches'
import type { DocumentToAgree } from '@/lib/useAgreements'
{%- if cookiecutter.data_export != "excluded" %}
import { useDataExportOffered } from '@/lib/useDataExport'
{%- endif %}
import { look, spacing } from '@/theme'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Heading } from './Heading'
import { Screen } from './Screen'
import { Text } from './Text'
import { TextButton } from './TextButton'
import { router } from 'expo-router'
import { AccessibilityInfo, Linking, Text as NativeText, StyleSheet, View } from 'react-native'

type AgreementQuestionProps = {
  owed: DocumentToAgree[]
  error?: string
  sending: boolean
  onAgree: () => void
}

/** Every legal document to agree to, together: what changed in each, its full text, and one button for them all. */
export function AgreementQuestion({ owed, error, sending, onAgree }: AgreementQuestionProps) {
  const { t } = useTranslation()
  const { selfDeletion } = useServerSwitches()
{%- if cookiecutter.data_export != "excluded" %}
  const mayExport = useDataExportOffered()
{%- endif %}
  const heading = useRef<ComponentRef<typeof NativeText>>(null)

  // It takes the place of the screen they were on: a screen reader starts here.
  useEffect(() => {
    AccessibilityInfo.sendAccessibilityEvent(heading.current as ComponentRef<typeof NativeText>, 'focus')
  }, [])

  async function signOut() {
    await leaveThisPhone()
    router.replace('/login')
  }

  return (
    <Screen testID="agreement">
      <Heading ref={heading} testID="agreement-heading">
        {t('agreementHeading')}
      </Heading>
      <Text testID="agreement-body">{t('agreementBody')}</Text>
      {owed.map(({ text, document, title, changes, page }) => (
        <View key={text} testID={`agreement-${document}`} style={styles.document}>
          <Heading testID={`agreement-title-${document}`}>{title}</Heading>
          {changes.length > 0 && <Text testID={`agreement-changes-${document}`}>{t('agreementChanges')}</Text>}
          {changes.map(({ label, note }) => (
            <View key={label}>
              <Text muted>{t('agreementVersion', { label })}</Text>
              <Text testID={`agreement-note-${document}-${label}`}>{note}</Text>
            </View>
          ))}
          <Text
            testID={`agreement-read-${document}`}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(page)}
          >
            <NativeText style={look.link()}>{t('agreementRead', { title })}</NativeText>
          </Text>
        </View>
      ))}
      {error && <ErrorText testID="agreement-error">{error}</ErrorText>}
      <Button
        testID="agreement-agree"
        labelTestID="agreement-agree-label"
        disabled={sending}
        label={t('agreementAgree')}
        onPress={onAgree}
      />
      <Text muted>{t('agreementOtherwise')}</Text>
{%- if cookiecutter.data_export != "excluded" %}
      {mayExport && (
        <TextButton
          testID="agreement-export"
          label={t('agreementExport')}
          onPress={() => router.push('/profile/data-export')}
        />
      )}
{%- endif %}
      {selfDeletion && (
        <TextButton
          testID="agreement-delete"
          label={t('agreementDelete')}
          onPress={() => router.push('/profile/delete')}
        />
      )}
      <TextButton testID="agreement-sign-out" label={t('homeLogout')} onPress={signOut} />
    </Screen>
  )
}

const styles = StyleSheet.create({ document: { gap: spacing.sm } })
