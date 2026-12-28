'use client'

import type React from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { Badge } from '@/components/base/badge'
import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { type ProviderAccount, useConnections } from '@/lib/useConnections'

import { AutoFormButton } from './AutoFormButton'
import { ProviderIcon } from './ProviderIcon'

export type ConnectionsListProps = {
  initialProviders: ProviderAccount[]
  // Absolute URLs, computed server-side by the page (see AutoFormButton).
  connectAction: string
  callbackUrl: string
  // A failed connect arrives as a query param: shown inline, not as a toast nobody was watching
  // for, then stripped from the URL so a refresh doesn't repeat it.
  connectError?: string
}

export function ConnectionsList({ initialProviders, connectAction, callbackUrl, connectError }: ConnectionsListProps) {
  const { t } = useClientTranslation(['auth'])
  const { errorMessage, providers, handleDisconnect, connected } = useConnections({ initialProviders, connectError })
  const panel = (children: React.ReactNode) => (
    <SettingsPanel title={t('auth:profileConnectionsPanelTitle')} description={t('auth:profileConnectionsPanelHint')}>
      {children}
    </SettingsPanel>
  )
  if (providers.length === 0) {
    return panel(<EmptyState>{t('auth:profileConnectionsEmpty')}</EmptyState>)
  }

  return panel(
    <>
      <FieldError className="border-b border-border px-5 py-3">{errorMessage}</FieldError>
      <SettingsRows>
        {providers.map((provider) => {
          const account = connected.find((connectedAccount) => connectedAccount.provider.id === provider.id)
          const connectPayload = { provider: provider.id, callback_url: callbackUrl, process: 'connect' }

          return (
            <li key={provider.id} className="flex items-center justify-between gap-2 px-5 py-4">
              <div className="flex items-center gap-2">
                <ProviderIcon providerId={provider.id} name={provider.name} iconUrl={provider.icon} />
                <span>{provider.name}</span>
                <Badge variant={account ? 'default' : 'outline'}>
                  {account ? t('auth:profileConnectionsConnectedBadge') : t('auth:profileConnectionsNotConnectedBadge')}
                </Badge>
              </div>
              {account ? (
                <Button variant="outline" size="sm" onClick={() => handleDisconnect(provider.id, account.uid)}>
                  {t('auth:profileConnectionsDisconnectAction')}
                </Button>
              ) : (
                <AutoFormButton variant="outline" size="sm" action={connectAction} payload={connectPayload}>
                  {t('auth:profileConnectionsConnectAction')}
                </AutoFormButton>
              )}
            </li>
          )
        })}
      </SettingsRows>
    </>
  )
}
