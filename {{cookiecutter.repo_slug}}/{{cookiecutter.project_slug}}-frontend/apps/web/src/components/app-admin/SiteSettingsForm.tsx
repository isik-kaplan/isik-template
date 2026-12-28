'use client'

import type React from 'react'
import { useState } from 'react'

import { CheckSetting, ExplainedChoices, SettingsGroup } from '@/components/app-admin/settingsFields'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { toast } from 'sonner'

type Policy = ApiType<'SiteSettingsLoginPolicy'>
type SignupPolicy = ApiType<'SiteSettingsSignupPolicy'>

const LADDER: Policy[] = ['everyone', 'staff', 'superusers']
// Without invitations nobody could be let in by one, so that choice would only mean "Nobody".
const SIGNUPS: SignupPolicy[] = [{% if cookiecutter.invitations != "excluded" %}'open', 'invitations', 'closed'{% else %}'open', 'closed'{% endif %}]

/** Who may sign in, and who may sign up. Raising the first signs out everybody it no longer admits; only a superuser
 * may choose its top rung. Without `mayChange` they are shown, not offered: staff read the settings without the
 * permission to change them. */
type Changes = { login_policy: Policy; signup_policy: SignupPolicy; mail_the_people_signed_out: boolean }

export function SiteSettingsForm({
  settings,
  etag,
  isSuperuser,
  mayChange,
}: {
  settings: ApiType<'SiteSettings'>
  // The read's ETag header: the version this form was opened on.
  etag: string | null
  isSuperuser: boolean
  mayChange: boolean
}) {
  const { t } = useClientTranslation(['auth'])
  const saved = settings.login_policy ?? 'everyone'
  const [policy, setPolicy] = useState<Policy>(saved)
  const savedSignups = settings.signup_policy ?? 'open'
  const [signups, setSignups] = useState<SignupPolicy>(savedSignups)
  const [mail, setMail] = useState(false)
  // Only a stricter rung signs anybody out, so only then is there anybody to email.
  const raising = LADDER.indexOf(policy) > LADDER.indexOf(saved)
  // Spelled out because i18next-parser only finds a literal key.
  const labels: Record<Policy, string> = {
    everyone: t('auth:settingsPolicyEveryone'),
    staff: t('auth:settingsPolicyStaff'),
    superusers: t('auth:settingsPolicySuperusers'),
  }
  const hints: Record<Policy, string> = {
    everyone: t('auth:settingsPolicyEveryoneHint'),
    staff: t('auth:settingsPolicyStaffHint'),
    superusers: t('auth:settingsPolicySuperusersHint'),
  }
  const signupLabels: Record<SignupPolicy, string> = {
    open: t('auth:settingsSignupOpen'),
    invitations: t('auth:settingsSignupInvitations'),
    closed: t('auth:settingsSignupClosed'),
  }
  const signupHints: Record<SignupPolicy, string> = {
    open: t('auth:settingsSignupOpenHint'),
    invitations: t('auth:settingsSignupInvitationsHint'),
    closed: t('auth:settingsSignupClosedHint'),
  }

  const { run, isRunning } = usePageAct(
    'site-settings:save',
    (api, { changes }: { changes: Changes; version: string | null }, { headers }) =>
      api.updateSiteSettings(changes, headers),
    {
      version: ({ version }) => version,
      said: () => ({ failed: t('auth:settingsSaveError') }),
      // Said here rather than as `done`: how many it signed out is only known from the answer.
      onDone: ({ signed_out: count = 0 }) => {
        toast.success(count ? t('auth:settingsSaved', { count }) : t('auth:settingsSavedPlain'))
      },
    }
  )

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void run({
      changes: { login_policy: policy, signup_policy: signups, mail_the_people_signed_out: raising && mail },
      version: etag,
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit}>
      <SettingsGroup first legend={t('auth:settingsPolicyLegend')}>
        <ExplainedChoices
          name="login_policy"
          value={policy}
          choices={LADDER.map((rung) => ({
            value: rung,
            label: labels[rung],
            hint: hints[rung],
            disabled: !mayChange || (rung === 'superusers' && !isSuperuser),
          }))}
          onValue={setPolicy}
        />
      </SettingsGroup>
      <SettingsGroup legend={t('auth:settingsSignupLegend')}>
        <ExplainedChoices
          name="signup_policy"
          value={signups}
          choices={SIGNUPS.map((choice) => ({
            value: choice,
            label: signupLabels[choice],
            hint: signupHints[choice],
            disabled: !mayChange,
          }))}
          onValue={setSignups}
        />
      </SettingsGroup>
      {mayChange && (
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border px-4 py-3">
          {raising && (
            <div className="flex flex-col gap-2 text-sm">
              <p className="font-medium text-destructive">{t('auth:settingsPolicyRaising')}</p>
              <CheckSetting
                label={t('auth:settingsMailLabel')}
                hint={t('auth:settingsMailHint')}
                value={mail}
                onValue={setMail}
              />
            </div>
          )}
          <Button
            type="submit"
            className="ml-auto"
            disabled={isRunning || (policy === saved && signups === savedSignups)}
          >
            {t('auth:settingsSave')}
          </Button>
        </div>
      )}
    </form>
  )
}
