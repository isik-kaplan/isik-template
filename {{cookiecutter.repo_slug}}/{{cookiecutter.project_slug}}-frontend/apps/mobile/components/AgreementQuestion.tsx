import { type ComponentRef, useEffect, useRef, useState } from 'react'

import { leaveThisPhone } from '@/lib/ageGate'
import { useTranslation } from '@/lib/i18n'
import { useServerSwitches } from '@/lib/serverSwitches'
import type { DocumentToAgree } from '@/lib/useAgreements'
{%- if cookiecutter.data_export != "excluded" %}
import { useDataExportOffered } from '@/lib/useDataExport'
{%- endif %}
import { look, spacing, useTheme } from '@/theme'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Heading } from './Heading'
import { Screen } from './Screen'
import { Text } from './Text'
import { TextButton } from './TextButton'
import { router } from 'expo-router'
import { AccessibilityInfo, Linking, Text as NativeText, Pressable, StyleSheet, View } from 'react-native'

type AgreementQuestionProps = {
  owed: DocumentToAgree[]
  error?: string
  sending: boolean
  onAgree: () => void
}

/** Every legal document to agree to, together: what changed in each, its full text and a box to tick, and one button
 *  once all are ticked. */
export function AgreementQuestion({ owed, error, sending, onAgree }: AgreementQuestionProps) {
  const { t } = useTranslation()
  const { selfDeletion } = useServerSwitches()
  const { colors } = useTheme()
  // By text, so a version that came into force meanwhile starts unticked.
  const [ticked, setTicked] = useState<string[]>([])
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
      <View style={styles.centred}>
        <Heading ref={heading} testID="agreement-heading">
          {t('agreementHeading')}
        </Heading>
        <Text testID="agreement-body">{t('agreementBody')}</Text>
      </View>
      {owed.map(({ text, document, title, changes, page }) => {
        const checked = ticked.includes(text)
        const state = { checked }
        return (
          <View key={text} testID={`agreement-${document}`} style={[styles.document, { borderColor: colors.border }]}>
            <Pressable
              testID={`agreement-tick-${document}`}
              accessibilityRole="checkbox"
              accessibilityState={state}
              onPress={() => setTicked(checked ? ticked.filter((each) => each !== text) : [...ticked, text])}
              style={styles.tick}
            >
              <View
                testID={`agreement-box-${document}`}
                style={[styles.box, { borderColor: checked ? colors.primary : colors.muted }]}
              >
                {checked && (
                  <View
                    testID={`agreement-mark-${document}`}
                    style={[styles.mark, { backgroundColor: colors.primary }]}
                  />
                )}
              </View>
              <View style={styles.words}>
                <Text testID={`agreement-title-${document}`}>{t('agreementTick', { title })}</Text>
              </View>
            </Pressable>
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
              accessibilityLabel={`${t('agreementRead')}: ${title}`}
              onPress={() => void Linking.openURL(page)}
            >
              <NativeText style={look.link()}>{t('agreementRead')}</NativeText>
            </Text>
          </View>
        )
      })}
      {error && <ErrorText testID="agreement-error">{error}</ErrorText>}
      <Button
        testID="agreement-agree"
        labelTestID="agreement-agree-label"
        disabled={sending || !owed.every(({ text }) => ticked.includes(text))}
        label={t('agreementContinue')}
        onPress={onAgree}
      />
      <View style={styles.centred}>
        <Text muted>{t('agreementOtherwise')}</Text>
      </View>
      <View style={styles.ways}>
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
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  centred: { alignItems: 'center', gap: spacing.sm },
  document: { gap: spacing.sm, borderWidth: 1, padding: spacing.md },
  tick: { flexDirection: 'row', gap: spacing.md },
  box: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 12, height: 12 },
  words: { flex: 1 },
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, rowGap: spacing.md },
})
