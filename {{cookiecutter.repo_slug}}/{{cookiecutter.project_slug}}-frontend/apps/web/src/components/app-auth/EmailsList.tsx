'use client'

import { MoreHorizontalIcon } from 'lucide-react'

import { ConfirmButton } from '@/components/app/ConfirmButton'
import { Overlay, OverlayContent, OverlayTrigger } from '@/components/app/Overlay'
import { SettingsPanel, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'

import { useClientTranslation } from '@/i18n/client'
import type { EmailAddress } from '@/lib/useEmailRowActions'
import { useEmails } from '@/lib/useEmails'

export type EmailsListProps = {
  initialEmails: EmailAddress[]
}

export function EmailsList({ initialEmails }: EmailsListProps) {
  const { t } = useClientTranslation(['auth'])
  const {
    makePrimary,
    remove,
    handleAddEmail,
    emails,
    formState,
    handleFormStateEvent,
    formErrors,
    isSubmitting,
    resendVerification,
  } = useEmails({ initialEmails })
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
                      <ConfirmButton
                        label={t('auth:profileEmailRemoveAction')}
                        title={t('auth:profileEmailRemoveTitle', { email: emailAddress.email })}
                        hint={t('auth:profileEmailRemoveHint')}
                        variant="ghost"
                        size="default"
                        className="justify-start text-destructive"
                        destructive
                        onConfirm={() => remove(emailAddress.email)}
                      />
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
