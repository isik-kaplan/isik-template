#!/usr/bin/env node
/**
 * Which source files each mutation shard mutates. Mutants are sharded, not tests: a mutant dies to any
 * test, so every shard runs the whole suite. Grouped by purpose, so a red shard says where to look.
 *
 *     npx stryker run --mutate "$(node scripts/mutation-shards.mjs auth)"
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// `--mutate` replaces the config's list rather than narrowing it, so its exclusions are carried over.
const EXCLUDED = JSON.parse(readFileSync(join(import.meta.dirname, '../stryker.config.json'), 'utf8')).mutate.filter(
  (pattern) => pattern.startsWith('!')
)

// `[key]` is a glob character class; `[[]` and `[]]` match a bracket literally, and Stryker ignores backslashes.
const escapeGlob = (file) => file.replace(/[[\]]/g, (bracket) => (bracket === '[' ? '[[]' : '[]]'))

export const mutateFor = (shard) => [...SHARDS[shard].map(escapeGlob), ...EXCLUDED].join(',')

export const SHARDS = {
{%- if cookiecutter.offline != "excluded" %}
  // Working offline: the copy on the device, its page and what waits in it.
  offline: [
    'src/app/offline/page.tsx',
    'src/components/app/OfflineProvider.tsx',
    'src/components/app/WaitingChanges.tsx',
    'src/components/app-auth/OfflinePanel.tsx',
    'src/components/app-offline/OfflineDesk.tsx',
    'src/components/app-offline/OfflineInbox.tsx',
    'src/components/app-offline/OfflineProfile.tsx',
    'src/components/app-offline/OfflineStatus.tsx',
    'src/components/app-offline/OfflineWaiting.tsx',
    'src/lib/offline.ts',
    'src/lib/offlineChanges.ts',
    'src/lib/offlineKept.ts',
    'src/lib/useStaffEdit.ts',
  ],
{%- endif %}
  // Backend plumbing: config, the session, i18n and request helpers.
  request: [
    'src/config/public.ts',
    'src/config/server.ts',
    'src/i18n/client.ts',
    'src/i18n/config.ts',
    'src/i18n/server.ts',
    'src/lib/LanguageContext.tsx',
    'src/lib/TimeZoneContext.tsx',
    'src/lib/lastTimeZone.ts',
    'src/lib/timeZoneCookie.ts',
    'src/lib/when.ts',
    'src/lib/access.ts',
    'src/lib/pendingAct.ts',
    'src/lib/afterSignIn.ts',
    'src/lib/SessionContext.tsx',
    'src/lib/apiClients.ts',
    'src/lib/postForm.ts',
    'src/lib/missingPermissions.ts',
    'src/lib/apiOrigin.ts',
    'src/lib/authOrigin.ts',
    'src/lib/getSession.ts',
    'src/lib/hosts.ts',
    'src/lib/isLocalDevHost.ts',
    'src/lib/oauthScopes.ts',
{%- if cookiecutter.social_login != "excluded" %}
    'src/lib/passwords.ts',
{%- endif %}
    'src/lib/reauthentication.ts',
    'src/lib/secondFactor.ts',
    'src/lib/requestOrigin.ts',
{%- if cookiecutter.profile_photo != "excluded" %}
    'src/lib/photoUrl.ts',
{%- endif %}
    'src/lib/sentry.ts',
    'src/lib/sentryTunnel.ts',
    'src/lib/startSentry.ts',
    'src/lib/signupOpen.ts',
    'src/lib/monkeypatches.ts',
    'src/lib/resolveLanguage.ts',
    'src/lib/serverApi.ts',
{%- if cookiecutter.impersonation != "excluded" %}
    'src/lib/impersonation.ts',
{%- endif %}
    'src/lib/sessionChannel.ts',
{%- if cookiecutter.social_login != "excluded" %}
    'src/lib/socialProviders.ts',
{%- endif %}
    'src/lib/submit.ts',
    'src/lib/tooManyRequests.ts',
    'src/lib/tooManyRequestsMessage.ts',
    'src/lib/visitor.ts',
    'src/lib/appLinks.ts',
    'src/app/.well-known/apple-app-site-association/route.ts',
    'src/app/.well-known/assetlinks.json/route.ts',
    'src/proxy.ts',
    'src/lib/adminPaths.ts',
    'src/lib/shellSurface.ts',
  ],
  // Signing in and up, and every screen of that flow.
  auth: [
    'src/app/auth/age/page.tsx',
    'src/app/auth/too-young/page.tsx',
    'src/components/app-auth/AgeBanner.tsx',
    'src/components/app-auth/AgeQuestion.tsx',
    'src/components/app-auth/BirthDateField.tsx',
    'src/lib/age.ts',
    'src/lib/useAgeAnswer.ts',
    'src/lib/useSignupAge.ts',
{%- if cookiecutter.social_login != "excluded" %}
    'src/app/auth/callback-complete/page.tsx',
    'src/app/auth/complete-signup/page.tsx',
{%- endif %}
    'src/app/auth/deletion-scheduled/page.tsx',
    'src/app/auth/forgot-password/page.tsx',
    'src/app/auth/layout.tsx',
    'src/app/auth/login/page.tsx',
{%- if cookiecutter.oauth_provider != "excluded" %}
    'src/app/auth/oauth/authorize/page.tsx',
{%- endif %}
    'src/app/auth/password-reset-email-sent/page.tsx',
    'src/app/auth/password-reset/[key]/page.tsx',
    'src/app/auth/prove/page.tsx',
{%- if cookiecutter.social_login != "excluded" %}
    'src/app/auth/provider-error/page.tsx',
{%- endif %}
    'src/app/auth/signup-email-sent/page.tsx',
    'src/app/auth/signup/page.tsx',
    'src/app/auth/verify-email-declined/page.tsx',
    'src/app/auth/verify-email/[key]/page.tsx',
    'src/app/auth/verify-email-required/page.tsx',
{%- if cookiecutter.phone != "excluded" %}
    'src/app/auth/verify-phone/page.tsx',
{%- endif %}
    'src/components/app-auth/AuthCard.tsx',
    'src/lib/deletionScheduled.ts',
    'src/components/app-auth/AutoFormButton.tsx',
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/app-auth/CompleteSignupForm.tsx',
{%- endif %}
    'src/components/app-auth/ForgotPasswordForm.tsx',
    'src/components/app-auth/LoginForm.tsx',
    'src/components/app-auth/NameFields.tsx',
    'src/components/app-auth/PasswordInput.tsx',
    'src/components/app-auth/PhoneField.tsx',
    'src/components/app-auth/ProveByCodeForm.tsx',
    'src/components/app-auth/ProveContent.tsx',
    'src/components/app-auth/ProvePasswordForm.tsx',
    'src/components/app-auth/ProveSetPasswordByEmail.tsx',
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/app-auth/ProviderIcon.tsx',
{%- endif %}
    'src/components/app-auth/ResetPasswordForm.tsx',
    'src/components/app-auth/SignupForm.tsx',
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/app-auth/SeparatorWithText.tsx',
    'src/components/app-auth/SocialLoginButtons.tsx',
    'src/components/app-auth/SocialLoginSection.tsx',
{%- endif %}
    'src/components/app-auth/VerifyEmailButton.tsx',
{%- if cookiecutter.phone != "excluded" %}
    'src/components/app-auth/VerifyPhoneForm.tsx',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/app-auth/icons/brands.tsx',
{%- endif %}
    'src/config/names.ts',
    'src/config/phone.ts',
    'src/lib/languageName.ts',
    'src/lib/names.ts',
    'src/lib/newPassword.ts',
    'src/lib/phone.ts',
    'src/lib/useForgotPassword.ts',
    'src/lib/useResetPassword.ts',
    'src/components/app-auth/FormField.tsx',
    'src/lib/useLogin.ts',
    'src/lib/useProveByCode.ts',
    'src/lib/useProvePassword.ts',
    'src/lib/useSignup.ts',
    'src/lib/useVerifyEmail.ts',
{%- if cookiecutter.social_login != "excluded" %}
    'src/lib/useCompleteSignup.ts',
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
    'src/lib/useVerifyPhone.ts',
{%- endif %}
  ],
  // The signed-in account pages.
  profile: [
{%- if cookiecutter.oauth_provider != "excluded" %}
    'src/app/profile/(tabs)/applications/page.tsx',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    'src/app/profile/(tabs)/connections/page.tsx',
{%- endif %}
    'src/app/profile/(tabs)/details/page.tsx',
    'src/app/profile/(tabs)/emails/page.tsx',
    'src/app/profile/(tabs)/layout.tsx',
    'src/app/profile/(tabs)/notification-settings/page.tsx',
    'src/app/profile/(tabs)/notifications/page.tsx',
    'src/app/profile/(tabs)/password/page.tsx',
{%- if cookiecutter.phone != "excluded" %}
    'src/app/profile/(tabs)/phone/page.tsx',
{%- endif %}
    'src/app/profile/(tabs)/sessions/page.tsx',
    'src/app/profile/(tabs)/settings/page.tsx',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'src/app/profile/(tabs)/tokens/page.tsx',
{%- endif %}
    'src/app/profile/layout.tsx',
    'src/app/profile/page.tsx',
    'src/components/app-auth/BrowserPushPanel.tsx',
    'src/components/app-auth/ChangePasswordForm.tsx',
    'src/app/profile/(tabs)/activity/page.tsx',
    'src/components/app-auth/ActivityLog.tsx',
    'src/components/app-auth/ActivityTimeline.tsx',
    'src/lib/activity.ts',
{%- if cookiecutter.data_export != "excluded" %}
    'src/components/app-auth/DataExport.tsx',
{%- endif %}
    'src/components/app-auth/DeleteAccount.tsx',
{%- if cookiecutter.oauth_provider != "excluded" %}
    'src/components/app-auth/AuthorizedApplicationsList.tsx',
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/app-auth/ConnectionsList.tsx',
{%- endif %}
    'src/components/app-auth/EmailsList.tsx',
    'src/components/app-auth/LogoutButton.tsx',
    'src/components/app-auth/NotificationBell.tsx',
    'src/components/app-auth/LatestNotifications.tsx',
    'src/components/app-auth/NotificationRow.tsx',
    'src/components/app-auth/ActivityHeader.tsx',
    'src/components/app-auth/InboxHeader.tsx',
    'src/lib/inboxTopics.ts',
    'src/lib/noticeStep.ts',
    'src/components/app-auth/Inbox.tsx',
    'src/components/app-auth/NotificationSettings.tsx',
    'src/components/app-auth/NotificationsList.tsx',
    'src/lib/browserPush.ts',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'src/components/app-auth/PersonalAccessTokenForm.tsx',
    'src/components/app-auth/PersonalAccessTokensList.tsx',
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
    'src/components/app-auth/PhoneSection.tsx',
{%- endif %}
    'src/components/app-auth/ProfileDetails.tsx',
    'src/components/app-auth/ProfileNameForm.tsx',
{%- if cookiecutter.profile_photo != "excluded" %}
    'src/components/app-auth/ProfilePhoto.tsx',
{%- endif %}
    'src/components/app-auth/ProfileHeading.tsx',
    'src/components/app-auth/ProfileShell.tsx',
    'src/lib/profileSections.ts',
    'src/components/app-auth/RefusedEmailBanner.tsx',
    'src/components/app-auth/SecondFactorBanner.tsx',
    'src/components/app-auth/SessionsList.tsx',
{%- if cookiecutter.impersonation != "excluded" %}
    'src/components/app-auth/SupportSessionsList.tsx',
    'src/components/app-auth/ImpersonationBanner.tsx',
{%- endif %}
    'src/components/app-auth/SettingsList.tsx',
    'src/lib/formatUserAgent.ts',
    'src/lib/historyLabels.ts',
    'src/lib/useAccountDeletion.ts',
    'src/lib/useEmailRowActions.ts',
{%- if cookiecutter.webhooks != "excluded" %}
    'src/app/webhooks/layout.tsx',
    'src/app/webhooks/page.tsx',
    'src/components/app-webhooks/WebhookEndpoints.tsx',
    'src/app/admin/webhooks/[id]/page.tsx',
    'src/app/admin/webhooks/page.tsx',
    'src/components/app-webhooks/DeliveriesBulkActions.tsx',
    'src/components/app-webhooks/RetryDeliveryButton.tsx',
    'src/components/app-webhooks/UnparkEndpointButton.tsx',
    'src/components/app-webhooks/standing.ts',
{%- endif %}
    'src/lib/useChangePassword.ts',
    'src/lib/useEmails.ts',
    'src/lib/notificationsRead.ts',
    'src/lib/useDays.ts',
    'src/lib/useInbox.ts',
    'src/lib/useLatestNotifications.ts',
    'src/lib/useUnread.ts',
    'src/lib/useNotificationSettings.ts',
    'src/lib/useProfileNames.ts',
    'src/lib/useSessions.ts',
    'src/lib/useSettings.ts',
{%- if cookiecutter.social_login != "excluded" %}
    'src/lib/useConnections.ts',
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
    'src/lib/usePhoneNumber.ts',
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
    'src/lib/useProfilePhoto.ts',
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'src/lib/useMakeToken.ts',
    'src/lib/usePersonalAccessTokens.ts',
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
    'src/app/admin/webhooks/resource.ts',
    'src/lib/useWebhookEndpoints.ts',
{%- endif %}
  ],
{%- if cookiecutter.oauth_provider == "excluded" %}
  // The scope checklist tokens, groups and people pick from, and the look several forms share.
  scopes: ['src/components/app-applications/ScopeChecklist.tsx', 'src/components/app-applications/fieldClass.ts'],
{%- else %}
  // The OAuth provider: registering applications, the consent pages and approvals.
  oauth: [
    'src/app/applications/[id]/page.tsx',
    'src/app/applications/layout.tsx',
    'src/app/applications/new/page.tsx',
    'src/app/applications/page.tsx',
    'src/app/auth/oauth/error/page.tsx',
    'src/app/device/page.tsx',
    'src/app/admin/app-approvals/[id]/page.tsx',
    'src/app/admin/app-approvals/page.tsx',
    'src/components/app-applications/ApplicationLifecycle.tsx',
    'src/components/app-applications/ApplicationStatusBadge.tsx',
    'src/components/app-applications/ApprovalPanel.tsx',
    'src/components/app-applications/EditApplicationForm.tsx',
    'src/components/app-applications/IssuedSecret.tsx',
    'src/components/app-applications/RegisterApplication.tsx',
    'src/components/app-applications/RegisterApplicationForm.tsx',
    'src/components/app-applications/RotateSecretPanel.tsx',
    'src/components/app-applications/ScopeChecklist.tsx',
    'src/components/app-applications/fieldClass.ts',
    'src/components/app-auth/ConsentSignOut.tsx',
    'src/components/app-device/DeviceConsent.tsx',
    'src/lib/applicationApproval.ts',
    'src/lib/applicationGrant.ts',
    'src/lib/redirectUris.ts',
    'src/app/admin/app-approvals/resource.ts',
    'src/lib/useEditApplication.ts',
    'src/lib/useRegisterApplication.ts',
  ],
{%- endif %}
  // What runs in the background, and the exports it makes.
  background: [
    'src/app/admin/task-runs/[id]/page.tsx',
    'src/app/admin/task-runs/page.tsx',
    'src/app/admin/tasks/[name]/page.tsx',
    'src/app/admin/tasks/page.tsx',
    'src/components/app/KeepFresh.tsx',
    'src/components/app/RunProgress.tsx',
    'src/components/app/StopRunButton.tsx',
    'src/components/app-admin/RunAgainButton.tsx',
    'src/components/app-admin/StartTaskForm.tsx',
    'src/components/app-admin/TaskSettingsForm.tsx',
    'src/lib/runFiles.ts',
    'src/lib/taskRuns.ts',
{%- if cookiecutter.people_export != "excluded" %}
    'src/app/admin/people/exports/page.tsx',
    'src/components/app-admin/ColumnPicker.tsx',
    'src/components/app-admin/LastExport.tsx',
    'src/components/app-admin/PeopleExport.tsx',
    'src/lib/peopleExport.ts',
{%- endif %}
    'src/app/admin/scheduled-tasks/resource.ts',
    'src/app/admin/task-runs/resource.ts',
    'src/app/admin/tasks/resource.ts',
  ],
  // The admin: its shell, managing people and groups, the site settings and the scheduled tasks.
  people: [
    'src/components/app-admin/AskAgesForm.tsx',
    'src/app/admin/groups/[id]/page.tsx',
    'src/app/admin/labels/[id]/page.tsx',
    'src/app/admin/email-domains/[id]/page.tsx',
    'src/app/admin/groups/new/page.tsx',
    'src/app/admin/labels/new/page.tsx',
    'src/app/admin/email-domains/new/page.tsx',
    'src/app/admin/groups/page.tsx',
    'src/app/admin/labels/page.tsx',
    'src/app/admin/email-domains/page.tsx',
    'src/app/admin/announcements/[id]/page.tsx',
    'src/app/admin/announcements/new/page.tsx',
    'src/app/admin/announcements/page.tsx',
    'src/app/admin/layout.tsx',
    'src/app/admin/page.tsx',
    'src/app/admin/people/[id]/page.tsx',
    'src/app/admin/people/page.tsx',
    'src/app/admin/scheduled-tasks/page.tsx',
    'src/app/admin/settings/page.tsx',
    'src/components/app-admin/AdminPage.tsx',
    'src/components/app/DashboardShell.tsx',
    'src/components/app/TopBar.tsx',
    'src/lib/navGroups.ts',
    'src/app/admin/features/[name]/page.tsx',
    'src/app/admin/features/everyone/page.tsx',
    'src/app/admin/features/page.tsx',
    'src/app/admin/notifications/page.tsx',
    'src/app/admin/notifications/[id]/page.tsx',
    'src/app/admin/scheduled-tasks/[name]/page.tsx',
    'src/components/app-admin/HistoryTable.tsx',
    'src/components/app-admin/NoticeChannels.tsx',
    'src/components/app-admin/NoticePolicyForm.tsx',
    'src/components/app-admin/GrantFeatureForm.tsx',
    'src/components/app-admin/PersonFeatures.tsx',
    'src/components/app-admin/PersonSettings.tsx',
    'src/components/app-admin/FeatureChangesForm.tsx',
    'src/lib/featureGrants.ts',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'src/app/admin/tokens/[id]/page.tsx',
    'src/app/admin/tokens/page.tsx',
    'src/components/app-admin/RevokeTokenButton.tsx',
    'src/components/app-admin/TokensBulkActions.tsx',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    'src/app/admin/support-sessions/page.tsx',
    'src/app/admin/support-sessions/[id]/page.tsx',
    'src/components/app-admin/ImpersonateButton.tsx',
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    'src/app/admin/invitations/new/page.tsx',
    'src/app/admin/invitations/[id]/page.tsx',
    'src/app/admin/invitations/page.tsx',
    'src/app/admin/join-links/new/page.tsx',
    'src/app/admin/join-links/[id]/page.tsx',
    'src/app/admin/join-links/page.tsx',
    'src/app/auth/invitation/[token]/page.tsx',
    'src/components/app-invitations/AddressCodeCard.tsx',
    'src/components/app-invitations/AddressCodeForm.tsx',
    'src/components/app-invitations/InvitationAnswer.tsx',
    'src/components/app-invitations/InviteForm.tsx',
    'src/components/app-invitations/InvitationsBulkActions.tsx',
    'src/components/app-invitations/InvitedAsNotice.tsx',
    'src/components/app-invitations/JoinLinkActions.tsx',
    'src/components/app-invitations/JoinLinkForm.tsx',
    'src/components/app-invitations/JoinLinkUrl.tsx',
    'src/components/app-invitations/UnsentInvitation.tsx',
    'src/components/app-invitations/JoinLinksBulkActions.tsx',
    'src/components/app-invitations/WithdrawInvitationButton.tsx',
    'src/lib/invited.ts',
    'src/lib/useAddressCode.ts',
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    'src/app/admin/store-events/[id]/page.tsx',
    'src/app/admin/store-events/page.tsx',
    'src/components/app-admin/RetryStoreEventButton.tsx',
    'src/lib/storeEvents.ts',
{%- endif %}
    'src/components/app-admin/DeleteAccountButton.tsx',
{%- if cookiecutter.data_export != "excluded" %}
    'src/components/app-admin/ExportDataButton.tsx',
    'src/lib/dataExport.ts',
{%- endif %}
    'src/components/app-admin/GroupForm.tsx',
    'src/components/app-admin/LabelForm.tsx',
    'src/components/app-admin/EmailDomainListForm.tsx',
    'src/components/app-admin/AnnouncementForm.tsx',
    'src/lib/announcements.ts',
    'src/lib/peopleFilters.ts',
    'src/components/app-admin/GroupsBulkActions.tsx',
    'src/components/app-admin/PeopleBulkActions.tsx',
    'src/components/app-admin/ResetSecondFactorButton.tsx',
    'src/components/app-admin/TryEmailAgainButton.tsx',
{%- if cookiecutter.profile_photo != "excluded" %}
    'src/components/app-admin/RemovePersonPhotoButton.tsx',
{%- endif %}
    'src/components/app-admin/ScheduleEditor.tsx',
    'src/components/app-admin/ScheduledTaskActions.tsx',
    'src/components/app-admin/ScheduledTasksBulkActions.tsx',
    'src/components/app-admin/SiteSettingsForm.tsx',
    'src/components/app-admin/SiteSwitchesForm.tsx',
    'src/components/app-people/ManageUserForm.tsx',
    'src/lib/adminSections.ts',
    'src/lib/bulkAct.ts',
    'src/lib/permissionLabels.ts',
    'src/lib/scheduledTasks.ts',
    'src/lib/sidebarCookie.ts',
    'src/lib/sidebarState.ts',
    'src/app/admin/announcements/resource.ts',
    'src/app/admin/email-domains/resource.ts',
    'src/app/admin/features/resource.ts',
    'src/app/admin/groups/resource.ts',
    'src/app/admin/labels/resource.ts',
    'src/app/admin/notifications/resource.ts',
    'src/app/admin/people/resource.ts',
    'src/components/app-admin/AnnouncementAudience.tsx',
    'src/components/app-admin/settingsFields.tsx',
    'src/components/app-people/AccessFields.tsx',
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    'src/app/admin/tokens/resource.ts',
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    'src/app/admin/support-sessions/resource.ts',
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    'src/app/admin/invitations/resource.ts',
    'src/app/admin/join-links/resource.tsx',
{%- endif %}
{%- if cookiecutter.invitations != "excluded" or cookiecutter.personal_access_tokens != "excluded" %}
    'src/lib/endOfDay.ts',
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    'src/app/admin/store-events/resource.ts',
{%- endif %}
  ],
  // Second factors: the login challenge and the profile tab.
  factors: [
    'src/app/auth/two-factor/page.tsx',
    'src/app/profile/(tabs)/two-factor/page.tsx',
    'src/components/app-auth/MfaChallengeForm.tsx',
    'src/components/app-auth/PasskeyList.tsx',
    'src/components/app-auth/PasskeySignIn.tsx',
    'src/components/app-auth/RecoveryCodesReveal.tsx',
    'src/components/app-auth/RecoveryCodesSection.tsx',
    'src/components/app-auth/TotpSetup.tsx',
    'src/lib/askForAssertion.ts',
    'src/lib/readTwoFactor.ts',
    'src/lib/useFactorSubmit.ts',
    'src/lib/useMfaChallenge.ts',
    'src/lib/useRecoveryCodes.ts',
    'src/lib/useTotpSetup.ts',
    'src/lib/usePasskeySignIn.ts',
    'src/lib/usePasskeys.ts',
  ],
  // The legal pages, the links to them, the cookie disclosure, and writing them in the admin.
  legal: [
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/app/admin/documents/[id]/page.tsx',
    'src/app/admin/documents/page.tsx',
    'src/app/docs/legal/[doc]/page.tsx',
    'src/app/docs/legal/page.tsx',
{%- endif %}
    'src/app/docs/layout.tsx',
    'src/app/docs/storage/page.tsx',
    'src/app/whats-new/page.tsx',
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/components/app-legal/AgreementGate.tsx',
    'src/components/app-legal/AgreementQuestion.tsx',
    'src/components/app-legal/LegalConsentNotice.tsx',
    'src/components/app-legal/LegalBar.tsx',
    'src/components/app-legal/legalDocumentPage.tsx',
    'src/app/docs/legal/[doc]/[version]/page.tsx',
    'src/lib/markdownHeadings.ts',
{%- endif %}
    'src/components/app-legal/CookieCard.tsx',
    'src/components/app-legal/SiteAnalytics.tsx',
    'src/components/app-legal/SiteFooter.tsx',
    'src/components/app/SurfaceSync.tsx',
    'src/components/app-legal/LegalPaper.tsx',
    'src/components/app-legal/StorageChoices.tsx',
    'src/components/app-legal/StorageTickBox.tsx',
    'src/config/cookieCard.ts',
    'src/lib/cookieCard.ts',
    'src/lib/useStorageDraft.ts',
    'src/components/app-legal/StorageDisclosure.tsx',
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/components/app-admin/LegalVersionEditor.tsx',
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    'src/app/admin/attachments/[id]/page.tsx',
    'src/app/admin/attachments/page.tsx',
    'src/app/admin/libraries/[key]/page.tsx',
    'src/app/admin/libraries/page.tsx',
    'src/components/app-admin/AttachmentDetailsForm.tsx',
    'src/components/app-admin/AttachmentsBulkActions.tsx',
    'src/components/app-admin/AttachmentLibraries.tsx',
    'src/components/app-admin/AttachmentLink.tsx',
    'src/components/app-admin/DeleteAttachmentButton.tsx',
    'src/components/app-admin/UploadAttachmentButton.tsx',
    'src/components/app/LibraryPicker.tsx',
    'src/components/app/ReferenceChip.tsx',
    'src/components/app/VariableChip.tsx',
    'src/lib/attachments.ts',
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/components/app-admin/NewDraftButton.tsx',
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    'src/lib/attachmentUrls.ts',
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/lib/agreements.ts',
    'src/lib/useAgreements.ts',
    'src/lib/legalDocuments.ts',
    'src/lib/legalDocumentList.ts',
{%- endif %}
    'src/lib/analytics.ts',
    'src/lib/analyticsChoice.ts',
    'src/lib/storageChoices.ts',
    'src/lib/analyticsView.ts',
    'src/lib/countView.ts',
    'src/lib/googleAnalytics.ts',
    'src/lib/storageDisclosure.ts',
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/app/admin/documents/resource.ts',
    'src/lib/useLegalVersion.ts',
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    'src/app/admin/attachments/resource.tsx',
    'src/app/admin/libraries/resource.ts',
{%- endif %}
  ],
  // The app shell and shared components.
  ui: [
    'src/app/apple-icon.tsx',
    'src/app/icon.tsx',
    'src/app/layout.tsx',
    'src/app/manifest.ts',
    'src/app/monkeypatches.tsx',
    'src/app/not-found.tsx',
    'src/components/app/GoBack.tsx',
    'src/app/too-many-requests/page.tsx',
    'src/app/page.tsx',
    'src/lib/brandIcon.tsx',
    'src/components/app-auth/LanguageSwitcher.tsx',
    'src/components/app-search/CommandPalette.tsx',
    'src/components/app/ConflictNotice.tsx',
    'src/components/app/EditMode.tsx',
    'src/components/app/Editor.tsx',
{%- if cookiecutter.__attachments != "excluded" %}
    'src/components/app/RichTextEditor.tsx',
    'src/lib/richTextExtensions.ts',
{%- endif %}
    'src/components/app/Calendar.tsx',
    'src/components/app/ConfirmButton.tsx',
    'src/components/app/DayCards.tsx',
    'src/components/app/DayField.tsx',
    'src/components/app/DayPicker.tsx',
    'src/components/app/OneTimeSecret.tsx',
    'src/components/app/Filters/DayRangeFilter.tsx',
    'src/components/app/Filters/QuickFilters.tsx',
    'src/lib/brandTheme.ts',
    'src/components/app/Filters/FilterBar.tsx',
    'src/components/app/Filters/FilterControl.tsx',
    'src/components/app/Filters/MoreFilters.tsx',
    'src/components/app/Filters/RemoteFilter.tsx',
    'src/components/app/Filters/ResourceFilters.tsx',
    'src/components/app/Filters/SearchFilter.tsx',
    'src/components/app/Filters/SelectFilter.tsx',
    'src/components/app/Filters/filterSpec.ts',
    'src/components/app/Filters/ManyFilter.tsx',
    'src/components/app/Filters/DateFilter.tsx',
    'src/components/app/Filters/useFilterParams.ts',
    'src/components/app/LoadingOverlay.tsx',
{%- if cookiecutter.legal_documents != "excluded" %}
    'src/components/app/Markdown.tsx',
{%- endif %}
    'src/components/app/Overlay.tsx',
    'src/components/app/SettingsPanel.tsx',
    'src/components/app/Paginator.tsx',
    'src/components/app/RemoteCombobox.tsx',
    'src/components/app/RemoteMultiPicker.tsx',
    'src/components/app/BulkSelection.tsx',
    'src/components/app/SortableHeader.tsx',
    'src/components/app/ResourcePaginator.tsx',
    'src/components/app/SessionWatcher.tsx',
    'src/components/app/ThemeToggle.tsx',
    'src/components/app/ForgottenTheme.tsx',
    'src/components/app/DetailPanel.tsx',
    'src/components/app/EmptyState.tsx',
    'src/components/app/IconTile.tsx',
    'src/components/app/ListTable.tsx',
    'src/components/app/PageTitle.tsx',
{%- if cookiecutter.profile_photo != "excluded" %}
    'src/components/app/PersonPhoto.tsx',
{%- endif %}
    'src/components/app/TablePanel.tsx',
    'src/components/app/Unfold.tsx',
    'src/components/app/When.tsx',
    'src/hooks/use-mobile.ts',
    'src/lib/queryGrammar.ts',
    'src/lib/searchableResources.ts',
    'src/lib/utils.ts',
  ],
  // What pages are declared with: lists, details, buttons, fields and forms.
  pages: [
    'src/components/app/Block.tsx',
    'src/components/app/act.tsx',
    'src/components/app/fields.tsx',
    'src/components/app-admin/pages/RowTable.tsx',
    'src/components/app-admin/pages/detailPage.tsx',
    'src/components/app-admin/pages/fields.tsx',
    'src/components/app-admin/pages/listPage.tsx',
    'src/components/app-admin/pages/listing.tsx',
    'src/components/app-admin/pages/newPage.tsx',
    'src/components/app-admin/pages/resource.ts',
    'src/components/app-admin/pages/visit.ts',
    'src/lib/usePageAct.ts',
    'src/lib/useRecord.ts',
  ],
  // The generated trees: almost half of what the shared components cost, so a shard of their own.
  tree: ['src/components/app/Tree.tsx', 'src/components/app/trees.ts'],
  // The painted pictures, and choosing them.
  paint: [
    'src/components/app/PaintedPage.tsx',
    'src/components/app/PaintedTree.tsx',
    'src/components/app/Painting.tsx',
    'src/components/app/PaintingOptions.tsx',
    'src/config/paintings.ts',
    'src/lib/PaintingsContext.tsx',
    'src/lib/paint/Shape.ts',
    'src/lib/paint/Sheet.ts',
    'src/lib/paint/chance.ts',
    'src/lib/paint/counting.ts',
    'src/lib/paint/grain.ts',
    'src/lib/paint/leaves.ts',
    'src/lib/paint/page.ts',
    'src/lib/paint/seasons.ts',
    'src/lib/paint/tree.ts',
    'src/lib/paintings.ts',
    'src/lib/paintingsHere.ts',
  ],
  // The base components every screen is built from.
  base: [
    'src/components/base/avatar.tsx',
    'src/components/base/badge.tsx',
    'src/components/base/button.tsx',
    'src/components/base/card.tsx',
    'src/components/base/dialog.tsx',
    'src/components/base/drawer.tsx',
    'src/components/base/field-error.tsx',
    'src/components/base/input.tsx',
    'src/components/base/label.tsx',
    'src/components/base/popover.tsx',
    'src/components/base/segmented-code-input.tsx',
    'src/components/base/select.tsx',
    'src/components/base/switch.tsx',
{%- if cookiecutter.social_login != "excluded" %}
    'src/components/base/separator.tsx',
{%- endif %}
    'src/components/base/sidebar.tsx',
    'src/components/base/skeleton.tsx',
    'src/components/base/sonner.tsx',
    'src/components/base/table.tsx',
    'src/components/base/tabs.tsx',
    'src/components/base/tooltip.tsx',
  ],
}

// Only when run as a command: the shard test imports SHARDS.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  cli(process.argv[2])
}

function cli(argument) {
  if (argument === '--list') {
    for (const [name, files] of Object.entries(SHARDS)) console.log(`${name} (${files.length} files)`)
  } else if (argument === '--json') {
    // CI builds its matrix from this, so a new shard needs no CI change.
    console.log(JSON.stringify(Object.keys(SHARDS)))
  } else if (Object.hasOwn(SHARDS, argument ?? '')) {
    console.log(mutateFor(argument))
  } else {
    console.error(`unknown shard ${JSON.stringify(argument)}. one of: ${Object.keys(SHARDS).join(', ')}`)
    process.exit(2)
  }
}
