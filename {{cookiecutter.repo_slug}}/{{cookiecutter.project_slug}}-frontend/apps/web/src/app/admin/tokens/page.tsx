import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
import { listPage } from '@/components/app-admin/pages/listPage'

import { mayRevokeTokens } from '@/lib/access'

import { tokens } from './resource'

/** Everybody's personal access tokens, for staff; whoever manages accounts revokes them. */
export default listPage(tokens, {
  filters: (by, { t }) => [by.search(), by.person('user', t('auth:staffTokensOwnerFilter'))],
  sort: ['created_at', 'expires_at', 'last_used_at'],
  fields: (show, { me, t }) => [
    show.person(({ user: id, owner: name }) => ({ id, name }), t('auth:staffTokensColumnOwner'), { strong: true }),
    show.own('name', t('auth:staffTokensColumnName'), { strong: false }),
    // Counted, not listed: the token's own page names each one.
    show.note(
      ({ scopes }) =>
        scopes.length ? t('auth:staffTokensScopeCount', { count: scopes.length }) : t('auth:staffTokensNoScopes'),
      t('auth:staffTokensColumnScopes')
    ),
    show.day('expires_at', t('auth:staffTokensColumnExpires'), t('auth:staffTokensNever')),
    show.day('last_used_at', t('auth:staffTokensColumnLastUsed'), t('auth:staffTokensNever')),
    mayRevokeTokens(me) && { className: 'text-right', cell: ({ id }) => <RevokeTokenButton id={id} /> },
  ],
  bulk: { may: mayRevokeTokens, acts: () => <TokensBulkActions /> },
})
