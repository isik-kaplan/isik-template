import { Button, Heading, ListRow, Screen, Text, TextButton } from '@/components'

{% if cookiecutter.billing != "excluded" -%}
import { billingIsOn } from '@/lib/billing'
{% endif -%}
import { useTranslation } from '@/lib/i18n'
{% if cookiecutter.offline != "excluded" -%}
import { useDeviceCopy } from '@/lib/offline'
{% endif -%}
{% if cookiecutter.personal_access_tokens != "excluded" -%}
import { personalAccessTokensAreOn } from '@/lib/personalAccessTokens'
{% endif -%}
import { useTotpSupported } from '@/lib/secondFactor'
import { useServerSwitches } from '@/lib/serverSwitches'
{% if cookiecutter.social_login != "excluded" -%}
import { passwordsSignIn, socialLoginIsOn } from '@/lib/socialProviders'
{% endif -%}
{% if cookiecutter.data_export != "excluded" -%}
import { useDataExportOffered } from '@/lib/useDataExport'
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
  {
    testID: 'profile-notification-settings-link',
    labelKey: 'profileNotificationSettingsLinkLabel',
    href: '/profile/notification-settings' as const,
  },
  { testID: 'profile-settings-link', labelKey: 'profileSettingsLinkLabel', href: '/profile/settings' as const },
{%- if cookiecutter.personal_access_tokens != "excluded" %}
  { testID: 'profile-tokens-link', labelKey: 'profileTokensLinkLabel', href: '/profile/tokens' as const },
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
  {
    testID: 'profile-applications-link',
    labelKey: 'profileAuthorizedApplicationsLinkLabel',
    href: '/profile/applications' as const,
  },
  {
    testID: 'profile-registered-link',
    labelKey: 'profileRegisteredApplicationsLinkLabel',
    href: '/profile/registered' as const,
  },
  { testID: 'profile-device-link', labelKey: 'profileDeviceLinkLabel', href: '/profile/device' as const },
{%- endif %}
  { testID: 'profile-whats-new-link', labelKey: 'whatsNewTitle', href: '/profile/whats-new' as const },
{%- if cookiecutter.data_export != "excluded" %}
  { testID: 'profile-data-export-link', labelKey: 'profileDataExportLinkLabel', href: '/profile/data-export' as const },
{%- endif %}
  { testID: 'profile-delete-link', labelKey: 'profileDeleteLinkLabel', href: '/profile/delete' as const },
] as const
{%- if cookiecutter.oauth_provider != "excluded" %}

// Shown while the server lets applications in.
const OF_APPLICATIONS: string[] = ['/profile/applications', '/profile/registered', '/profile/device']
{%- endif %}

const APPEARANCE_LABELS = {
  system: 'appearanceSystem',
  light: 'appearanceLight',
  dark: 'appearanceDark',
} as const

export default function Profile() {
  const { t } = useTranslation()
  const { appearance, choose } = useAppearance()
  const totp = useTotpSupported()
{%- if cookiecutter.offline != "excluded" %}
  const copy = useDeviceCopy()
{%- endif %}
  const { selfDeletion{% if cookiecutter.oauth_provider != "excluded" %}, applicationsOn{% endif %} } = useServerSwitches()
{%- if cookiecutter.data_export != "excluded" %}
  const dataExportOffered = useDataExportOffered()
{%- endif %}

  return (
    <Screen testID="profile-menu" back>
      <Heading testID="profile-heading">{t('profileMenuHeading')}</Heading>
{%- if cookiecutter.social_login == "excluded" and cookiecutter.personal_access_tokens == "excluded" and cookiecutter.oauth_provider == "excluded" and cookiecutter.data_export == "excluded" %}
      {LINKS.filter(
        (link) => (link.href !== '/profile/two-factor' || totp) && (link.href !== '/profile/delete' || selfDeletion)
      ).map((link) => (
{%- elif cookiecutter.social_login == "excluded" %}
      {LINKS.filter(
        (link) =>
          (link.href !== '/profile/two-factor' || totp) &&
          (link.href !== '/profile/delete' || selfDeletion){% if cookiecutter.data_export != "excluded" %} &&
          (link.href !== '/profile/data-export' || dataExportOffered){% endif %}{% if cookiecutter.personal_access_tokens != "excluded" %} &&
          (link.href !== '/profile/tokens' || personalAccessTokensAreOn()){% endif %}{% if cookiecutter.oauth_provider != "excluded" %} &&
          (applicationsOn || !OF_APPLICATIONS.includes(link.href)){% endif %}
      ).map((link) => (
{%- else %}
      {LINKS.filter(
        (link) =>
          (link.href !== '/profile/password' || passwordsSignIn()) &&
          (link.href !== '/profile/connections' || socialLoginIsOn()) &&
          (link.href !== '/profile/two-factor' || totp) &&
          (link.href !== '/profile/delete' || selfDeletion){% if cookiecutter.data_export != "excluded" %} &&
          (link.href !== '/profile/data-export' || dataExportOffered){% endif %}{% if cookiecutter.personal_access_tokens != "excluded" %} &&
          (link.href !== '/profile/tokens' || personalAccessTokensAreOn()){% endif %}{% if cookiecutter.oauth_provider != "excluded" %} &&
          (applicationsOn || !OF_APPLICATIONS.includes(link.href)){% endif %}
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
{%- if cookiecutter.offline != "excluded" %}
      {copy !== null && (
        <Button
          testID="profile-offline-link"
          label={t('profileOfflineLinkLabel')}
          onPress={() => router.push('/profile/offline')}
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
