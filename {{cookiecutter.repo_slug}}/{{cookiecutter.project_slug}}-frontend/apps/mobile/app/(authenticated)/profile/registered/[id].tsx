import { ApplicationFields, Button, ErrorText, Heading, IssuedSecret, Screen, Text, TextButton } from '@/components'

import { REDIRECT_GRANT, approvalLabel, grantLabel } from '@/lib/applications'
import { askFirst } from '@/lib/askFirst'
import { useTranslation } from '@/lib/i18n'
import { describedScopes, scopeLabel } from '@/lib/scopes'
import { useRegisteredApplication } from '@/lib/useRegisteredApplication'

import { useLocalSearchParams } from 'expo-router'

/** One application its owner registered: how it signs people in, what it may do, its secret and its life. */
export default function RegisteredApplication() {
  const { t } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const its = useRegisteredApplication(Number(id))
  const { application, form, busy } = its

  if (!application || !form)
    return (
      <Screen testID="registered-application-loading" back>
        {its.error && <ErrorText testID="registered-application-error">{its.error}</ErrorText>}
      </Screen>
    )

  // Always answered, though the API document can't say so of a field a request may leave out.
  const grant = application.authorization_grant_type ?? REDIRECT_GRANT
  const described = describedScopes(its.scopes)
  const inWords = (scopes: string[]) => scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')
  const waiting = (application.requested_scopes ?? []).filter((each) => !application.approved_scopes.includes(each))
  const standing = {
    pending: t('applicationPendingHint'),
    approved: t('applicationDisableHint'),
    withdrawn: t('applicationWithdrawnHint'),
    disabled: t('applicationDisabledHint'),
  }

  return (
    <Screen testID="registered-application" back>
      <Heading testID="registered-application-heading">{application.name}</Heading>
      <Text testID="registered-application-approval">{approvalLabel(application.approval, t)}</Text>
      <Text muted>{t('applicationClientId')}</Text>
      <Text testID="registered-application-client-id" selectable>
        {application.client_id}
      </Text>
      <Text muted>{t('applicationGrantLabel')}</Text>
      <Text testID="registered-application-grant">{grantLabel(grant, t)}</Text>
      <Text muted>{t('applicationApprovedScopes')}</Text>
      <Text testID="registered-application-approved">
        {inWords(application.approved_scopes) || t('applicationNoScopes')}
      </Text>
      {waiting.length > 0 && (
        <Text testID="registered-application-waiting" muted>
          {t('applicationWaitingScopes', { scopes: inWords(waiting) })}
        </Text>
      )}
      {its.error && <ErrorText testID="registered-application-error">{its.error}</ErrorText>}

      <ApplicationFields form={form} grant={grant} scopes={its.scopes} onChange={its.change} />
      <Button
        testID="application-save"
        label={t('applicationSave')}
        disabled={busy || !its.changed}
        onPress={() => its.save(application)}
      />
      {its.saved && <Text testID="application-saved">{t('applicationSaved')}</Text>}

      {application.client_type === 'confidential' && (
        <>
          <Text>{t('applicationRotateHint')}</Text>
          <TextButton
            testID="application-rotate-revoke"
            label={t('applicationRotateRevoke')}
            selected={its.revokeTokens}
            onPress={() => its.setRevokeTokens(!its.revokeTokens)}
          />
          <Button
            testID="application-rotate"
            label={t('applicationRotate')}
            disabled={busy}
            onPress={() => its.rotate()}
          />
          {its.secret && <IssuedSecret clientId={application.client_id} secret={its.secret} />}
        </>
      )}

      <Text testID="application-standing">{standing[application.approval]}</Text>
      {application.approval === 'approved' && (
        <Button
          testID="application-disable"
          label={t('applicationDisable')}
          disabled={busy}
          onPress={() => its.disable()}
        />
      )}
      {application.approval === 'disabled' && (
        <>
          <Button
            testID="application-restore"
            label={t('applicationRestore')}
            disabled={busy}
            onPress={() => its.restore()}
          />
          <Button
            testID="application-delete"
            label={t('applicationDelete')}
            disabled={busy}
            onPress={() =>
              askFirst(t, {
                title: t('applicationDeleteTitle', { name: application.name }),
                hint: t('applicationDeleteHint'),
                yes: t('applicationDelete'),
                act: () => its.remove(),
              })
            }
          />
        </>
      )}
    </Screen>
  )
}
