import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'
import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { sUseTranslation } from '@/i18n'
import { mayRevokeTokens, maySeeEveryToken } from '@/lib/access'
import { permissionLabels } from '@/lib/permissionLabels'
import { serverApi } from '@/lib/serverApi'

/** One personal access token in full: whose it is, each scope it holds, and when it was last used. */
export default async function StaffTokenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const api = await serverApi()
  const [{ data: me }, { data: token }] = await Promise.all([api.me(), api.staffPersonalAccessToken(id)])
  if (!me || !token || !maySeeEveryToken(me)) notFound()
  const { t, i18n } = await sUseTranslation(['auth'])
  // Only the scopes the asker could hand out come with a label; any other shows as its name.
  const { data: scopes } = await api.personalAccessTokenScopes()
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const back = { href: '/tokens', label: t('auth:staffTokensBack') }

  return (
    <AdminPage
      title={token.name}
      back={back}
      actions={mayRevokeTokens(me) && <RevokeTokenButton id={id} gone="/tokens" />}
    >
      <DetailPanel>
        <DetailRow label={t('auth:staffTokensColumnOwner')}>
          <Link href={`/people/${token.user}`} className="hover:underline">
            {token.owner}
          </Link>
        </DetailRow>
        <DetailRow label={t('auth:staffTokensColumnScopes')}>
          {permissionLabels(token.scopes, scopes).join(' · ') || t('auth:staffTokensNoScopes')}
        </DetailRow>
        <DetailRow label={t('auth:staffTokensMade')}>{when.format(new Date(token.created_at))}</DetailRow>
        <DetailRow label={t('auth:staffTokensColumnExpires')}>
          {token.expires_at ? when.format(new Date(token.expires_at)) : t('auth:staffTokensNever')}
        </DetailRow>
        <DetailRow label={t('auth:staffTokensColumnLastUsed')}>
          {token.last_used_at ? when.format(new Date(token.last_used_at)) : t('auth:staffTokensNever')}
        </DetailRow>
      </DetailPanel>
    </AdminPage>
  )
}
