import { AdminPage } from '@/components/app-admin/AdminPage'
import { ChannelTags, type NoticeKind } from '@/components/app-admin/NoticeChannels'
import { RowTable } from '@/components/app-admin/pages/RowTable'
import { fieldsFor } from '@/components/app-admin/pages/fields'
import { visit } from '@/components/app-admin/pages/visit'
import { TablePanel } from '@/components/app/TablePanel'
import { Badge } from '@/components/base/badge'

import type { Translate } from '@/i18n/config'

import { noticeKinds } from './resource'

const isRecorded = ({ source }: NoticeKind) => source === 'recorded'

function Kinds({ kinds, t, language }: { kinds: NoticeKind[]; t: Translate; language: string }) {
  const show = fieldsFor<NoticeKind>(language, ({ id }) => `/notifications/${id}`)
  return (
    <RowTable
      rows={kinds}
      keyOf={(kind) => kind.name}
      empty={t('auth:noticePoliciesEmpty')}
      fields={[
        show.own('label', t('auth:noticePoliciesColumnKind'), {
          under: (kind) => (
            <>
              {/* A recorded mail's description is its template: code, like the name. */}
              {kind.description && !isRecorded(kind) && (
                <span className="text-muted-foreground">{kind.description}</span>
              )}
              <span className="font-mono text-2xs text-muted-foreground">
                {isRecorded(kind) ? kind.description : kind.name}
              </span>
            </>
          ),
        }),
        {
          label: t('auth:noticePoliciesColumnChannels'),
          className: 'whitespace-normal',
          cell: (kind) =>
            isRecorded(kind) ? (
              <Badge variant="secondary">{t('auth:noticeRecorded')}</Badge>
            ) : (
              <ChannelTags kind={kind} t={t} />
            ),
        },
      ]}
      t={t}
    />
  )
}

/** Every notification kind for staff: the ones this app sends, by their channel policies, and apart from them the
 *  sign-in mail allauth sends itself and the app only records. Each kind's own page changes what its declaration lets staff change. */
export default async function NotificationPoliciesPage() {
  const { api, t, language } = await visit(noticeKinds.see)
  const kinds = (await api.noticeKindPolicies()).data ?? []

  return (
    <AdminPage title={t('auth:noticePoliciesTitle')} description={t('auth:noticePoliciesHint')}>
      <TablePanel title={t('auth:noticePoliciesTitle')}>
        <Kinds kinds={kinds.filter((kind) => !isRecorded(kind))} t={t} language={language} />
      </TablePanel>
      <TablePanel title={t('auth:noticeSignInMailTitle')}>
        <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
          {t('auth:noticeSignInMailHint')}
        </p>
        <Kinds kinds={kinds.filter(isRecorded)} t={t} language={language} />
      </TablePanel>
    </AdminPage>
  )
}
