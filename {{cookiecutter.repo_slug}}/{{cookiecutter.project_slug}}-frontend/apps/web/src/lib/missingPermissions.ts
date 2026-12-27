import { i18next } from '@/i18n/client'

import { toast } from 'sonner'

type Permission = { name: string; title: string }
export type Missing = { all_of: (Permission | Missing)[] } | { any_of: (Permission | Missing)[] }

/** "A and B", or "A or B", with a group inside another in brackets. */
export function missingInWords(missing: Missing): string {
  const [members, joiner] =
    'all_of' in missing
      ? [missing.all_of, i18next.t('common:missingAnd')]
      : [missing.any_of, i18next.t('common:missingOr')]
  return members.map((each) => ('name' in each ? each.title : `(${missingInWords(each)})`)).join(` ${joiner} `)
}

/** Beside whatever the page says went wrong: which permission a refused act wanted. The backend tells only those it
 *  is any use to. A read is left out, since pages ask for things on their own. */
export function sayingWhatIsMissing(baseFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
    const response = await baseFetch(input, init)
    if (response.status === 403 && method !== 'GET' && typeof window !== 'undefined') {
      const refusal = await response
        .clone()
        .json()
        .catch(() => {})
      if (refusal?.missing) {
        toast.error(i18next.t('common:missingPermissions', { permissions: missingInWords(refusal.missing) }))
      }
    }
    return response
  }
}
