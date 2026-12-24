'use client'

import { usePathname, useSearchParams } from 'next/navigation'

import { useCallback, useEffect, useRef, useState } from 'react'

import { useClientTranslation } from '@/i18n/client'

import { type DocumentToAgree, mayStayUnagreed } from './agreements'
import { createApi } from './apiClients'
import { apiOrigin } from './apiOrigin'
import { freshIdempotencyKey } from '@isikk/core'

// A tab stays open for days, and a version may come into force meanwhile.
export const ASK_AGAIN_AFTER_MS = 5 * 60 * 1000

/** The legal documents the signed-in person has to agree to before going on, and agreeing to them. Asked for in the
 *  browser, so no page waits on it, and never in the way: an ask that fails lets them go on. */
export function useAgreements() {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const open = mayStayUnagreed(pathname, useSearchParams())
  const [owed, setOwed] = useState<DocumentToAgree[]>([])
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const askedAt = useRef(0)

  const ask = useCallback(async () => {
    askedAt.current = Date.now()
    const { data } = await createApi(apiOrigin())
      .documentsToAgree()
      .catch((): { data?: DocumentToAgree[] } => ({}))
    // The next page asks again.
    if (!data) askedAt.current = 0
    const left = data ?? []
    setOwed(left)
    return left
  }, [])

  useEffect(() => {
    if (!open && Date.now() - askedAt.current >= ASK_AGAIN_AFTER_MS) void ask()
  }, [open, pathname, ask])

  /** Agrees to everything shown; whether nothing is left to ask. */
  async function agree(): Promise<boolean> {
    setSending(true)
    setError(undefined)
    const texts = owed.map(({ text }) => text)
    const answer = await createApi(apiOrigin())
      .agreeToDocuments(texts, freshIdempotencyKey()['Idempotency-Key'])
      .catch(() => undefined)
    let left = owed
    if (answer?.data) {
      left = answer.data
      setOwed(left)
    } else if (answer?.response.status === 404 || answer?.response.status === 409) {
      // Switched off, changed or saved already: the list says which.
      left = await ask()
    }
    setSending(false)
    if (left.length > 0) setError(left === owed ? t('legal:agreementError') : t('legal:agreementChanged'))
    return left.length === 0
  }

  return { asking: !open && owed.length > 0, owed, error, sending, agree }
}
