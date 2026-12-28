import { headers } from 'next/headers'

import type { Fields } from '@/components/app-admin/pages/fields'
import { resource } from '@/components/app-admin/pages/resource'
import { JoinLinkUrl } from '@/components/app-invitations/JoinLinkUrl'

import type { Translate } from '@/i18n/config'
import { mayMakeJoinLinks, maySeeJoinLinks } from '@/lib/access'
import { siblingOrigin } from '@/lib/hosts'
import { requestOrigin } from '@/lib/requestOrigin'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type JoinLink = ApiType<'PublicInvitation'>

export const joinLinks = resource({
  list: 'joinLinks',
  one: (api, id) => api.joinLink(id),
  path: '/join-links',
  see: maySeeJoinLinks,
  change: mayMakeJoinLinks,
  named: (link) => link.label,
  words: (t) => ({
    title: t('auth:joinLinksTitle'),
    hint: t('auth:joinLinksHint'),
    empty: t('auth:joinLinksEmpty'),
    noMatches: t('auth:joinLinksNoMatches'),
    search: t('auth:joinLinksSearchPlaceholder'),
    back: t('auth:joinLinksBack'),
    create: t('auth:joinLinkNew'),
    createHint: t('auth:joinLinkNewHint'),
  }),
})

/** The site's own origin, not admin.<domain>: whoever opens a link has no account yet. */
export const siteOrigin = async () => siblingOrigin(requestOrigin(await headers()), null)

/** Where a link leads, and how far it has been used. */
export const linkFields = (show: Fields<JoinLink>, t: Translate, site: string) => [
  show.text(
    ({ is_revoked, token, label }) =>
      is_revoked ? (
        t('auth:joinLinkRevokedStatus')
      ) : (
        <JoinLinkUrl url={`${site}/auth/invitation/${token}`} label={t('auth:joinLinkUrlLabel', { label })} />
      ),
    t('auth:joinLinksColumnLink')
  ),
  show.text(
    ({ max_uses: allowed, redemption_count: used }) =>
      allowed === null ? used : t('auth:joinLinkUsesOf', { used, allowed }),
    t('auth:joinLinksColumnUses')
  ),
]
