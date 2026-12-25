import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AdminPage } from '@/components/app-admin/AdminPage'
import { ChannelTags, type NoticeKind } from '@/components/app-admin/NoticeChannels'
import { ListTable } from '@/components/app/ListTable'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/base/table'

import { sUseTranslation } from '@/i18n'
import type { Translate } from '@/i18n/config'
import { maySeeNoticePolicies } from '@/lib/access'
import { serverApi } from '@/lib/serverApi'

function Kinds({ kinds, recorded, t }: { kinds: NoticeKind[]; recorded: boolean; t: Translate }) {
  return (
    <ListTable rows={kinds.length} empty={t('auth:noticePoliciesEmpty')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('auth:noticePoliciesColumnKind')}</TableHead>
          <TableHead>{t('auth:noticePoliciesColumnChannels')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {kinds.map((kind) => (
          <TableRow key={kind.name}>
            <TableCell className="whitespace-normal">
              <div className="flex flex-col gap-0.5">
                <Link href={`/notifications/${kind.id}`} className="font-medium underline-offset-4 hover:underline">
                  {kind.label}
                </Link>
                {/* A recorded mail's description is its template: code, like the name. */}
                {kind.description && !recorded && <span className="text-muted-foreground">{kind.description}</span>}
                <span className="font-mono text-2xs text-muted-foreground">
                  {recorded ? kind.description : kind.name}
                </span>
              </div>
            </TableCell>
            <TableCell className="whitespace-normal">
              {recorded ? (
                <Badge variant="secondary">{t('auth:noticeRecorded')}</Badge>
              ) : (
                <ChannelTags kind={kind} t={t} />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ListTable>
  )
}

/** Every notification kind for staff: the ones this app sends, by their channel policies, and apart from them the
 *  sign-in mail allauth sends itself and the app only records. Each kind's own page changes what its declaration lets staff change. */
export default async function NotificationPoliciesPage() {
  const api = await serverApi()
  const { data: me } = await api.me()
  if (!me || !maySeeNoticePolicies(me)) notFound()
  const { t } = await sUseTranslation(['auth'])
  const { data } = await api.noticeKindPolicies()
  const kinds = data ?? []
  const recorded = kinds.filter((kind) => kind.source === 'recorded')

  return (
    <AdminPage title={t('auth:noticePoliciesTitle')} description={t('auth:noticePoliciesHint')}>
      <TablePanel title={t('auth:noticePoliciesTitle')}>
        <Kinds kinds={kinds.filter((kind) => kind.source !== 'recorded')} recorded={false} t={t} />
      </TablePanel>
      <TablePanel title={t('auth:noticeSignInMailTitle')}>
        <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
          {t('auth:noticeSignInMailHint')}
        </p>
        <Kinds kinds={recorded} recorded t={t} />
      </TablePanel>
    </AdminPage>
  )
}
