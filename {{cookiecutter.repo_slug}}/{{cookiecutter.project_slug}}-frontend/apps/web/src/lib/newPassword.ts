import type { Translate } from '@/i18n/config'

import { z } from 'zod'

/** A password being set, refused here only for being shorter than the server allows. With no length known, whatever
 *  is typed is sent: the server judges it, and its own words are shown. */
export function newPasswordSchema(t: Translate, minLength: number | null | undefined) {
  const count = minLength ?? 0
  return z.string().min(count, t('auth:validationPasswordMinLength', { count }))
}
