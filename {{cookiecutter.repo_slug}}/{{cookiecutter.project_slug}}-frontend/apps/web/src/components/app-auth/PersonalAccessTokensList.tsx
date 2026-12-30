'use client'

import { useState } from 'react'

import type { Scope } from '@/components/app-applications/ScopeChecklist'
import { ConfirmButton } from '@/components/app/ConfirmButton'
import { EmptyState } from '@/components/app/EmptyState'
import { OneTimeSecret } from '@/components/app/OneTimeSecret'
import { SettingsPanel, SettingsPanelBody, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { scopeLabel } from '@/lib/oauthScopes'
import { usePageAct } from '@/lib/usePageAct'
import { type Token, usePersonalAccessTokens } from '@/lib/usePersonalAccessTokens'

import { PersonalAccessTokenForm } from './PersonalAccessTokenForm'

/** This person's tokens; a new one's token is shown here once, and never again. */
export function PersonalAccessTokensList({
  initialTokens,
  scopes,
  longest,
}: {
  initialTokens: Token[]
  scopes: Scope[]
  /** The most days a new one may last: null for no limit, undefined where it couldn't be read. */
  longest: number | null | undefined
}) {
  const { t } = useClientTranslation(['auth'])
  const { tokens, described, life, date, making, setMaking, issued, setIssued, made, forget } = usePersonalAccessTokens(
    {
      initialTokens,
      scopes,
    }
  )
  return (
    <SettingsPanel
      title={t('auth:profileTokensTitle')}
      description={t('auth:profileTokensHint')}
      actions={
        !making && (
          <Button variant="outline" size="sm" onClick={() => setMaking(true)}>
            {t('auth:profileTokensNew')}
          </Button>
        )
      }
    >
      {issued && (
        <div role="status" className="flex flex-col gap-2 border-b border-border bg-muted/30 px-5 py-4 text-sm">
          <p className="font-semibold">{t('auth:profileTokensIssuedTitle')}</p>
          <p className="text-muted-foreground">{t('auth:profileTokensIssuedHint')}</p>
          <OneTimeSecret value={issued}>
            <Button variant="outline" size="sm" onClick={() => setIssued(null)}>
              {t('auth:profileTokensIssuedDone')}
            </Button>
          </OneTimeSecret>
        </div>
      )}
      {making && (
        <SettingsPanelBody className="border-b border-border">
          <PersonalAccessTokenForm scopes={scopes} longest={longest} onMade={made} onCancel={() => setMaking(false)} />
        </SettingsPanelBody>
      )}
      {tokens.length === 0 ? (
        <EmptyState>{t('auth:profileTokensEmpty')}</EmptyState>
      ) : (
        <SettingsRows>
          {tokens.map((token) => (
            <li key={token.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4">
              <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                <span className="truncate font-medium">{token.name}</span>
                <span className="text-sm text-muted-foreground">
                  {token.scopes?.length
                    ? token.scopes.map((scope) => scopeLabel(scope, t, described)).join(' · ')
                    : t('auth:profileTokensNoScopes')}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {life(token)} ·{' '}
                  {token.last_used_at
                    ? t('auth:profileTokensLastUsed', { date: date(token.last_used_at) })
                    : t('auth:profileTokensNeverUsed')}
                </span>
              </div>
              <DeleteToken token={token} onDeleted={forget} />
            </li>
          ))}
        </SettingsRows>
      )}
    </SettingsPanel>
  )
}

function DeleteToken({ token, onDeleted }: { token: Token; onDeleted: (id: string) => void }) {
  const { t } = useClientTranslation(['auth'])
  const [open, setOpen] = useState(false)
  const { run, isRunning } = usePageAct(
    'tokens:revoke',
    (api, asked: string, { key }) => api.deletePersonalAccessToken(asked, key),
    {
      said: () => ({ done: t('auth:profileTokensDeleted'), failed: t('auth:profileTokensDeleteError') }),
      onDone: (_, asked) => {
        onDeleted(asked)
        return false
      },
    }
  )
  return (
    <ConfirmButton
      label={t('auth:profileTokensDelete')}
      title={t('auth:profileTokensDeleteTitle', { name: token.name })}
      hint={t('auth:profileTokensDeleteHint')}
      destructive
      isRunning={isRunning}
      open={open}
      onOpenChange={setOpen}
      onConfirm={() => void run(token.id)}
    />
  )
}
