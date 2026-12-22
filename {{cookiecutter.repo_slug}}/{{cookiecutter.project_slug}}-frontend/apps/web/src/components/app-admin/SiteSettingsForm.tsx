'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useId, useState } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'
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
  const router = useRouter()
  const id = useId()
  const { isSubmitting, submit } = useAPISubmit()
  const saving = useIdempotencyKey()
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

  // Resumes on the way back from proving who's saving them, against the version shown when it was asked.
  const save = useResumableAct(
    'site-settings:save',
    ({ changes, version }: { changes: Changes; version: string | null }) =>
      submit(
        (headers) => createApi(apiOrigin()).updateSiteSettings(changes, { ...headers, ...saving.headerFor(changes) }),
        {
          failure: t('auth:settingsSaveError'),
          etag: version,
          onStale: () => router.refresh(),
          // Said here rather than as `success`: how many it signed out is only known from the answer.
          onSuccess: ({ data }) => {
            const count = data.signed_out ?? 0
            toast.success(count ? t('auth:settingsSaved', { count }) : t('auth:settingsSavedPlain'))
            saving.used()
            router.refresh()
          },
        }
      )
  )

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    await save({
      changes: { login_policy: policy, signup_policy: signups, mail_the_people_signed_out: raising && mail },
      version: etag,
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit}>
      <fieldset className="p-4">
        <legend className="float-left mb-3 w-full text-sm font-medium">{t('auth:settingsPolicyLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {LADDER.map((rung) => (
            <div key={rung} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                id={`${id}-${rung}`}
                className="mt-1"
                name="login_policy"
                value={rung}
                checked={policy === rung}
                disabled={!mayChange || (rung === 'superusers' && !isSuperuser)}
                aria-describedby={`${id}-${rung}-hint`}
                onChange={() => setPolicy(rung)}
              />
              <span className="flex flex-col">
                <label htmlFor={`${id}-${rung}`}>{labels[rung]}</label>
                <span id={`${id}-${rung}-hint`} className="text-muted-foreground">
                  {hints[rung]}
                </span>
              </span>
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="border-t border-border p-4">
        <legend className="float-left mb-3 w-full text-sm font-medium">{t('auth:settingsSignupLegend')}</legend>
        <div className="clear-left flex flex-col gap-3">
          {SIGNUPS.map((choice) => (
            <div key={choice} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                id={`${id}-signup-${choice}`}
                className="mt-1"
                name="signup_policy"
                value={choice}
                checked={signups === choice}
                disabled={!mayChange}
                aria-describedby={`${id}-signup-${choice}-hint`}
                onChange={() => setSignups(choice)}
              />
              <span className="flex flex-col">
                <label htmlFor={`${id}-signup-${choice}`}>{signupLabels[choice]}</label>
                <span id={`${id}-signup-${choice}-hint`} className="text-muted-foreground">
                  {signupHints[choice]}
                </span>
              </span>
            </div>
          ))}
        </div>
      </fieldset>
      {mayChange && (
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border px-4 py-3">
          {raising && (
            <div className="flex flex-col gap-2 text-sm">
              <p className="font-medium text-destructive">{t('auth:settingsPolicyRaising')}</p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={mail}
                  onChange={(event) => setMail(event.target.checked)}
                />
                <span className="flex flex-col">
                  <span>{t('auth:settingsMailLabel')}</span>
                  <span className="text-muted-foreground">{t('auth:settingsMailHint')}</span>
                </span>
              </label>
            </div>
          )}
          <Button
            type="submit"
            className="ml-auto"
            disabled={isSubmitting || (policy === saved && signups === savedSignups)}
          >
            {t('auth:settingsSave')}
          </Button>
        </div>
      )}
    </form>
  )
}
