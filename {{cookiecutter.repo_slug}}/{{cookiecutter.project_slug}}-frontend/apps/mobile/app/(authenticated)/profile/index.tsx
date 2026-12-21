import { Button, Heading, ListRow, Screen, Text, TextButton } from '@/components'

{% if cookiecutter.billing != "excluded" -%}
import { billingIsOn } from '@/lib/billing'
{% endif -%}
import { useTranslation } from '@/lib/i18n'
import { useTotpSupported } from '@/lib/secondFactor'
import { selfDeletionIsOn } from '@/lib/selfDeletion'
{% if cookiecutter.social_login != "excluded" -%}
import { passwordsSignIn, socialLoginIsOn } from '@/lib/socialProviders'
{% endif -%}
import { APPEARANCES, spacing, useAppearance } from '@/theme'

import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'

const LINKS = [
  { testID: 'profile-details-link', labelKey: 'profileDetailsLinkLabel', href: '/profile/details' as const },
  { testID: 'profile-emails-link', labelKey: 'profileEmailsLinkLabel', href: '/profile/emails' as const },
{%- if cookiecutter.phone != "excluded" %}
  { testID: 'profile-phone-link', labelKey: 'profilePhoneLinkLabel', href: '/profile/phone' as const },
{%- endif %}
  { testID: 'profile-password-link', labelKey: 'profilePasswordLinkLabel', href: '/profile/password' as const },
{%- if cookiecutter.social_login != "excluded" %}
  {
    testID: 'profile-connections-link',
    labelKey: 'profileConnectionsLinkLabel',
    href: '/profile/connections' as const,
  },
{%- endif %}
  { testID: 'profile-two-factor-link', labelKey: 'profileTwoFactorLinkLabel', href: '/profile/two-factor' as const },
  { testID: 'profile-sessions-link', labelKey: 'profileSessionsLinkLabel', href: '/profile/sessions' as const },
  { testID: 'profile-whats-new-link', labelKey: 'whatsNewTitle', href: '/profile/whats-new' as const },
  { testID: 'profile-delete-link', labelKey: 'profileDeleteLinkLabel', href: '/profile/delete' as const },
] as const

const APPEARANCE_LABELS = {
  system: 'appearanceSystem',
  light: 'appearanceLight',
  dark: 'appearanceDark',
} as const

export default function Profile() {
  const { t } = useTranslation()
  const { appearance, choose } = useAppearance()
  const totp = useTotpSupported()

  return (
    <Screen testID="profile-menu" back>
      <Heading testID="profile-heading">{t('profileMenuHeading')}</Heading>
{%- if cookiecutter.social_login == "excluded" %}
      {LINKS.filter(
        (link) =>
          (link.href !== '/profile/two-factor' || totp) && (link.href !== '/profile/delete' || selfDeletionIsOn())
      ).map((link) => (
{%- else %}
      {LINKS.filter(
        (link) =>
          (link.href !== '/profile/password' || passwordsSignIn()) &&
          (link.href !== '/profile/connections' || socialLoginIsOn()) &&
          (link.href !== '/profile/two-factor' || totp) &&
          (link.href !== '/profile/delete' || selfDeletionIsOn())
      ).map((link) => (
{%- endif %}
        <Button key={link.href} testID={link.testID} label={t(link.labelKey)} onPress={() => router.push(link.href)} />
      ))}
{%- if cookiecutter.billing != "excluded" %}
      {billingIsOn() && (
        <Button
          testID="profile-membership-link"
          label={t('profileMembershipLinkLabel')}
          onPress={() => router.push('/profile/membership')}
        />
      )}
{%- endif %}
      <ListRow testID="appearance-row">
        <Text>{t('appearanceLabel')}</Text>
        <View testID="appearance-choices" style={styles.choices}>
          {APPEARANCES.map((each) => (
            <TextButton
              key={each}
              testID={`appearance-${each}`}
              label={t(APPEARANCE_LABELS[each])}
              selected={appearance === each}
              onPress={() => choose(each)}
            />
          ))}
        </View>
      </ListRow>
    </Screen>
  )
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', gap: spacing.md },
})
