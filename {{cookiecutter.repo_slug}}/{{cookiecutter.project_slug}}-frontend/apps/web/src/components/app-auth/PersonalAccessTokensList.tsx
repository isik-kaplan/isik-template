'use client'

import { useState, useSyncExternalStore } from 'react'

import type { Scope } from '@/components/app-applications/ScopeChecklist'
import { EmptyState } from '@/components/app/EmptyState'
import { SettingsPanel, SettingsPanelBody, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { describedScopes, scopeLabel } from '@/lib/oauthScopes'
import { hasPendingAct, useResumableAct } from '@/lib/pendingAct'

import { type ApiType, detailOf } from '@{{ cookiecutter.repo_slug }}/api'

import { PersonalAccessTokenForm } from './PersonalAccessTokenForm'
import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

type Token = ApiType<'PersonalAccessToken'>

// The act waiting is in this page's address and session storage, which nothing here changes from under it.
const staysPut = () => () => {}

/** Whether a moment has passed - read when the list renders, which is close enough for "expired". */
export function hasPassed(iso: string, now: number = Date.now()): boolean {
  return new Date(iso).getTime() <= now
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** This person's tokens; a new one's token is shown here once, and never again. */
export function PersonalAccessTokensList({ initialTokens, scopes }: { initialTokens: Token[]; scopes: Scope[] }) {
  const { t } = useClientTranslation(['auth'])
  const [tokens, setTokens] = useState(initialTokens)
  const [making, setMaking] = useState(false)
  // Back from proving who's making one, the form comes back too, to send it again. Read in the browser alone, where the
  // act is kept: the server's render and hydration's say no.
  const resumed = useSyncExternalStore(
    staysPut,
    () => hasPendingAct('tokens:make'),
    () => false
  )
  if (resumed && !making) setMaking(true)
  const [issued, setIssued] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  // Keyed by which one, so a retry after a lost answer is the same delete rather than a second.
  const deleting = useIdempotencyKey()
  const described = describedScopes(scopes)

  function made(token: Token) {
    setTokens((current) => [token, ...current])
    setIssued(token.token ?? null)
    setMaking(false)
  }

  const remove = useResumableAct('tokens:revoke', async (id: string) => {
    setPending(id)
    const { error, response } = await createApi(apiOrigin()).deletePersonalAccessToken(id, deleting.keyFor(id))
    setPending(null)

    if (response.ok) {
      deleting.used()
      setTokens((current) => current.filter((token) => token.id !== id))
      toast.success(t('auth:profileTokensDeleted'))
      return
    }

    toast.error(detailOf(error) ?? t('auth:profileTokensDeleteError'))
  })

  function life(token: Token): string {
    if (!token.expires_at) return t('auth:profileTokensNeverExpires')
    if (hasPassed(token.expires_at)) return t('auth:profileTokensExpired', { date: day(token.expires_at) })
    return t('auth:profileTokensExpires', { date: day(token.expires_at) })
  }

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
          <code className="font-mono break-all">{issued}</code>
          <Button variant="outline" size="sm" className="self-start" onClick={() => setIssued(null)}>
            {t('auth:profileTokensIssuedDone')}
          </Button>
        </div>
      )}
      {making && (
        <SettingsPanelBody className="border-b border-border">
          <PersonalAccessTokenForm scopes={scopes} onMade={made} onCancel={() => setMaking(false)} />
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
                    ? t('auth:profileTokensLastUsed', { date: day(token.last_used_at) })
                    : t('auth:profileTokensNeverUsed')}
                </span>
              </div>
              <Button variant="outline" size="sm" disabled={pending === token.id} onClick={() => remove(token.id)}>
                {t('auth:profileTokensDelete')}
              </Button>
            </li>
          ))}
        </SettingsRows>
      )}
    </SettingsPanel>
  )
}
