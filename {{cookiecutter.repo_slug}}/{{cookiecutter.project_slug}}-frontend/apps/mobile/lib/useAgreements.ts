import { useCallback, useEffect, useRef, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { legalDocumentsAreOn } from '@/lib/legalDocuments'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { freshIdempotencyKey } from '@isikk/core'
import { usePathname } from 'expo-router'

export type DocumentToAgree = ApiType<'DocumentToAgree'>

// The app stays open for days, and a version may come into force meanwhile.
export const ASK_AGAIN_AFTER_MS = 5 * 60 * 1000

// What opens without agreeing: deleting the account{% if cookiecutter.data_export != "excluded" %}, a copy of their data{% endif %}, and proving who they are for it.
const OPEN = ['/profile/delete', {% if cookiecutter.data_export != "excluded" %}'/profile/data-export', {% endif %}'/prove']

/** The legal documents the signed-in person has to agree to before going on, and agreeing to them. Never in the way:
 *  no screen waits on it, and an ask that fails lets them go on. */
export function useAgreements() {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  const pathname = usePathname()
  const open = OPEN.includes(pathname)
  const [owed, setOwed] = useState<DocumentToAgree[]>([])
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const askedAt = useRef(0)

  const ask = useCallback(async () => {
    askedAt.current = Date.now()
    // A locked keychain rejects.
    const answer = await getApi()
      .documentsToAgree(language)
      .catch(() => undefined)
    // The next screen asks again.
    if (!answer?.data) askedAt.current = 0
    const left = answer?.data ?? []
    setOwed(left)
    return left
  }, [language])

  useEffect(() => {
    if (legalDocumentsAreOn() && !open && Date.now() - askedAt.current >= ASK_AGAIN_AFTER_MS) void ask()
  }, [open, pathname, ask])

  /** Agrees to everything shown. */
  async function agree() {
    setSending(true)
    setError(undefined)
    const texts = owed.map(({ text }) => text)
    const answer = await getApi()
      .agreeToDocuments(texts, freshIdempotencyKey()['Idempotency-Key'], language)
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
    if (left.length > 0) setError(left === owed ? t('agreementError') : t('agreementChanged'))
  }

  return { asking: !open && owed.length > 0, owed, error, sending, agree }
}
