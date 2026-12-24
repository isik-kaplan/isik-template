'use client'

import { useRouter } from 'next/navigation'

import { useEffect, useState } from 'react'

import { SettingsPanel, SettingsPanelBody, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { isBeingPrepared } from '@/lib/dataExport'
import { useResumableAct } from '@/lib/pendingAct'

import { type ApiType, dataExportPath } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'
import { toast } from 'sonner'

// How often the page looks again while a copy is being prepared.
export const LOOK_AGAIN_MS = 5000

/** Asking for a copy of one's own data, and downloading it. The backend first sends them off to prove it is them. */
export function DataExport({ standing }: { standing: ApiType<'OwnDataExports'> }) {
  const { t, i18n } = useClientTranslation(['auth'])
  const router = useRouter()
  const asking = useIdempotencyKey()
  const [busy, setBusy] = useState(false)
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const preparing = standing.exports.some(isBeingPrepared)

  useEffect(() => {
    if (!preparing) return
    const looking = setInterval(() => router.refresh(), LOOK_AGAIN_MS)
    return () => clearInterval(looking)
  }, [preparing, router])

  // Resumes on the way back from proving it's them.
  const ask = useResumableAct('data-export:ask', async () => {
    setBusy(true)
    const { response } = await createApi(apiOrigin()).requestDataExport(asking.keyFor(null))
    setBusy(false)
    if (response.ok) asking.used()
    // Not now, because of one this page hasn't heard of: read again, it says so itself.
    else if (response.status !== 409) {
      toast.error(t('auth:dataExportError'))
      return
    }
    router.refresh()
  })

  return (
    <div id="data-export">
      <SettingsPanel
        title={t('auth:dataExportTitle')}
        footer={
          standing.enabled && (
            <Button
              variant="outline"
              disabled={busy || preparing || standing.next_at !== null}
              onClick={() => ask(undefined)}
            >
              {t('auth:dataExportAsk')}
            </Button>
          )
        }
      >
        <SettingsPanelBody className="gap-2">
          <p className="text-sm text-muted-foreground">
            {t('auth:dataExportExplained', { count: standing.keep_days })}
          </p>
          {standing.enabled && standing.next_at && !preparing && (
            <p className="text-sm text-muted-foreground">
              {t('auth:dataExportNext', { when: when.format(new Date(standing.next_at)) })}
            </p>
          )}
        </SettingsPanelBody>
        {standing.exports.length > 0 && (
          <SettingsRows className="border-t border-border">
            {standing.exports.map((each) => {
              const asked = when.format(new Date(each.created_at))
              const label = each.by_staff
                ? t('auth:dataExportByStaff', { when: asked })
                : t('auth:dataExportAsked', { when: asked })
              if (each.status === 'ready')
                return (
                  <SettingsRow
                    key={each.id}
                    label={label}
                    description={t('auth:dataExportReady', { until: when.format(new Date(each.expires_at as string)) })}
                  >
                    <Button
                      size="sm"
                      onClick={() => {
                        window.location.href = new URL(dataExportPath(each.id), apiOrigin()).href
                      }}
                    >
                      {t('auth:dataExportDownload')}
                    </Button>
                  </SettingsRow>
                )
              return (
                <SettingsRow
                  key={each.id}
                  label={label}
                  description={isBeingPrepared(each) ? t('auth:dataExportPreparing') : t('auth:dataExportFailed')}
                />
              )
            })}
          </SettingsRows>
        )}
      </SettingsPanel>
    </div>
  )
}
