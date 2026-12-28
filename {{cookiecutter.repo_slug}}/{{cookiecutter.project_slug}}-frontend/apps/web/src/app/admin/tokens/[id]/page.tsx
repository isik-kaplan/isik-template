import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'
import { detailPage } from '@/components/app-admin/pages/detailPage'

import { mayRevokeTokens } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'

import { tokens } from '../resource'

/** One personal access token in full: whose it is, each scope it holds, and when it was last used. */
export default detailPage(tokens, {
  // Only the scopes the asker could hand out come with a label; any other shows as its name.
  load: async ({ api }) => (await api.personalAccessTokenScopes()).data,
  actions: ({ me, id }) => mayRevokeTokens(me) && <RevokeTokenButton id={id} gone="/tokens" />,
  fields: (show, { t, more: scopes }) => [
    show.person(({ user: id, owner: name }) => ({ id, name }), t('auth:staffTokensColumnOwner')),
    show.text(
      (token) => permissionLabels(token.scopes, scopes).join(' · ') || t('auth:staffTokensNoScopes'),
      t('auth:staffTokensColumnScopes')
    ),
    show.moment('created_at', t('auth:staffTokensMade')),
    show.moment('expires_at', t('auth:staffTokensColumnExpires'), t('auth:staffTokensNever')),
    show.moment('last_used_at', t('auth:staffTokensColumnLastUsed'), t('auth:staffTokensNever')),
  ],
})
