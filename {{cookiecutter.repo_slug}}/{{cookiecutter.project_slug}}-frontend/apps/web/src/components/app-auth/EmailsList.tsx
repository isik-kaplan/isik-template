'use client'

import { useMemo, useState } from 'react'

import { MoreHorizontalIcon } from 'lucide-react'

import { Overlay, OverlayContent, OverlayTrigger } from '@/components/app/Overlay'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import { createAuthApi } from '@/lib/apiClients'
import { authOrigin } from '@/lib/authOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { useAuthValidatedFormState } from '@/lib/submit'
import type { EmailAddress } from '@/lib/useEmailRowActions'
import { useEmailRowActions } from '@/lib/useEmailRowActions'

import { z } from 'zod'

export type EmailsListProps = {
  initialEmails: EmailAddress[]
}

export function EmailsList({ initialEmails }: EmailsListProps) {
  const { t } = useClientTranslation(['auth'])
  const addEmailSchema = useMemo(() => z.object({ email: z.email(t('auth:validationEmailInvalid')) }), [t])
  const [emails, setEmails] = useState(initialEmails)
  const { formState, handleFormStateEvent, formErrors, isSubmitting, submit, resetFormState } =
    useAuthValidatedFormState(addEmailSchema, { email: '' })
  const actions = useEmailRowActions(t, setEmails)
  const { resendVerification } = actions
  // Resumed after a proof for the same address.
  const makePrimary = useResumableAct('emails:primary', actions.makePrimary)
  const remove = useResumableAct('emails:remove', actions.remove)

  async function handleAddEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    await submit(({ email }) => createAuthApi(authOrigin()).addEmail(email), {
      success: t('auth:profileEmailAdded'),
      failure: t('auth:profileEmailAddError'),
      onSuccess: ({ data }) => {
        setEmails(data.data as EmailAddress[])
        resetFormState()
      },
    })
  }

  return (
    <SettingsPanel
      title={t('auth:profileEmailsPanelTitle')}
      description={t('auth:profileEmailsPanelHint')}
      footer={
        <form method="post" onSubmit={handleAddEmail} className="flex w-full items-start gap-2">
          <Input
            type="email"
            placeholder={t('auth:emailLabel')}
            value={formState.email}
            onChange={handleFormStateEvent('email')}
            errorText={(formErrors?.email ?? formErrors?.non_field_errors)?.join('\n')}
          />
          <Button type="submit" disabled={isSubmitting}>
            {t('auth:profileEmailAddAction')}
          </Button>
        </form>
      }
    >
      <SettingsRows>
        {emails.map((emailAddress) => {
          // A verified primary has no actions: the trigger stays for layout but must not open empty.
          const hasActions = !emailAddress.primary || !emailAddress.verified

          return (
            <SettingsRow
              key={emailAddress.email}
              label={<span className="truncate">{emailAddress.email}</span>}
              badges={
                <>
                  {emailAddress.primary && <Badge variant="secondary">{t('auth:profileEmailPrimaryBadge')}</Badge>}
                  <Badge variant={emailAddress.verified ? 'default' : 'outline'}>
                    {emailAddress.verified
                      ? t('auth:profileEmailVerifiedBadge')
                      : t('auth:profileEmailUnverifiedBadge')}
                  </Badge>
                </>
              }
            >
              {hasActions ? (
                <Overlay breakpoint="md">
                  <OverlayTrigger>
                    <Button variant="ghost" size="icon-sm">
                      <MoreHorizontalIcon className="size-4" />
                      <span className="sr-only">{t('auth:profileEmailActionsLabel')}</span>
                    </Button>
                  </OverlayTrigger>
                  <OverlayContent align="end" className="flex flex-col gap-1 p-1">
                    {!emailAddress.primary && (
                      <Button
                        variant="ghost"
                        className="justify-start"
                        disabled={!emailAddress.verified}
                        onClick={() => makePrimary(emailAddress.email)}
                      >
                        {t('auth:profileEmailMakePrimaryAction')}
                      </Button>
                    )}
                    {!emailAddress.verified && (
                      <Button
                        variant="ghost"
                        className="justify-start"
                        onClick={() => resendVerification(emailAddress.email)}
                      >
                        {t('auth:profileEmailResendAction')}
                      </Button>
                    )}
                    {!emailAddress.primary && (
                      <Button
                        variant="ghost"
                        className="justify-start text-destructive"
                        onClick={() => remove(emailAddress.email)}
                      >
                        {t('auth:profileEmailRemoveAction')}
                      </Button>
                    )}
                  </OverlayContent>
                </Overlay>
              ) : (
                <Button variant="ghost" size="icon-sm" disabled>
                  <MoreHorizontalIcon className="size-4" />
                  <span className="sr-only">{t('auth:profileEmailActionsLabel')}</span>
                </Button>
              )}
            </SettingsRow>
          )
        })}
      </SettingsRows>
    </SettingsPanel>
  )
}
